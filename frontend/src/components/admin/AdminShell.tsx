"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  BellOff,
  ChefHat,
  ClipboardList,
  ConciergeBell,
  ExternalLink,
  FolderTree,
  History,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Palette,
  ReceiptIndianRupee,
  Settings,
  Table2,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Checking, SignedOut, WrongRole } from "@/components/staff/Gate";
import { DATA_CHANGED_EVENT, api } from "@/lib/api";
import { beep } from "@/lib/chime";
import { tableLabel } from "@/lib/format";
import { signOut, useSession } from "@/lib/session";
import { useApi } from "@/lib/hooks";
import { STAFF_CHANGED_EVENT } from "@/lib/roles";
import type { ActiveBill, StaffUser } from "@/lib/types";
import { cn, storage } from "@/lib/utils";
import { SetupWizard } from "./SetupWizard";
import { ToastProvider, useToast } from "./ui";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/billing", label: "Billing", icon: ReceiptIndianRupee, badge: "bills" as const },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/tables", label: "Tables & QR codes", icon: Table2 },
  { href: "/admin/staff", label: "Staff", icon: Users },
  { href: "/admin/categories", label: "Categories", icon: FolderTree },
  { href: "/admin/menu-items", label: "Menu Items", icon: UtensilsCrossed },
  { href: "/admin/bills", label: "Bill History", icon: History },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/themes", label: "Menu Themes", icon: Palette },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

/** Staff screens the admin can look at from the sidebar. Each is listed only once its token is set under Staff. */
const SCREENS = [
  { role: "Cashier", href: "/cashier", label: "Cashier screen", icon: ReceiptIndianRupee },
  { role: "Kitchen", href: "/kitchen", label: "Kitchen screen", icon: ChefHat },
  { role: "Waiter", href: "/waiter", label: "Waiter screen", icon: ConciergeBell },
] as const;

/**
 * Gate for every /admin page: signed in with the admin link, and first-run setup done. Until the restaurant has
 * tables (and so QR codes), the admin sees only the setup screen and the customer menu stays closed.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const { state, refresh } = useSession();
  const router = useRouter();

  if (state.status === "checking") return <Checking />;
  if (state.status === "signed-out") return <SignedOut />;
  const { session } = state;
  if (session.role !== "Admin") return <WrongRole role={session.role} screen="admin" />;

  if (!session.setupCompleted) {
    return (
      <ToastProvider>
        <SetupWizard
          onDone={async () => {
            await refresh();
            router.replace("/admin/tables");
          }}
        />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <Shell restaurant={session.restaurantName}>{children}</Shell>
    </ToastProvider>
  );
}

function Shell({ restaurant, children }: { restaurant: string; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [activeBills, setActiveBills] = useState<ActiveBill[] | null>(null);
  const [sound, setSound] = useState<boolean>(() => storage.get("rm_admin_sound", true));
  const seen = useRef<Map<number, number> | null>(null);
  const toast = useToast();
  const soundRef = useRef(sound);
  const staff = useApi<StaffUser[]>("/api/admin/staff");
  const reloadStaff = staff.reload;
  useEffect(() => {
    const onChange = () => void reloadStaff();
    window.addEventListener(STAFF_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(STAFF_CHANGED_EVENT, onChange);
  }, [reloadStaff]);
  const screens = SCREENS.filter((s) => staff.data?.some((u) => u.role === s.role && u.isActive));

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  // Close the mobile drawer whenever the route changes.
  const [drawerPath, setDrawerPath] = useState(pathname);
  if (drawerPath !== pathname) {
    setDrawerPath(pathname);
    setDrawer(false);
  }

  const poll = useCallback(async () => {
    try {
      const bills = await api.get<ActiveBill[]>("/api/admin/bills/active");
      setActiveBills(bills);
      const previous = seen.current;
      const next = new Map(bills.map((b) => [b.id, b.orderCount]));
      if (previous) {
        const fresh = bills.filter((b) => b.status === "Open" && b.orderCount > (previous.get(b.id) ?? 0));
        for (const b of fresh) toast.info(`New order from ${tableLabel(b.tableNumber)}`);
        if (fresh.length > 0 && soundRef.current) beep();
      }
      seen.current = next;
    } catch {
      /* the page itself surfaces connectivity errors */
    }
  }, [toast]);

  useEffect(() => {
    const first = setTimeout(() => void poll(), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void poll();
    }, 5_000);
    // Any change made in this browser (a bill paid, an order cancelled…) updates the sidebar badge at once.
    const onChange = () => void poll();
    window.addEventListener(DATA_CHANGED_EVENT, onChange);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, onChange);
    };
  }, [poll]);

  async function logout() {
    await signOut();
    router.replace("/");
  }

  const openBills = activeBills?.filter((b) => b.status === "Open").length ?? 0;
  const pendingBills = activeBills?.filter((b) => b.status === "Finalized").length ?? 0;

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-4">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-orange-50 text-orange-700" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
            )}
          >
            <Icon className={cn("size-[18px]", active ? "text-orange-600" : "text-zinc-400 group-hover:text-zinc-600")} />
            <span className="flex-1">{item.label}</span>
            {item.badge === "bills" && openBills + pendingBills > 0 && (
              <span className="flex gap-1">
                {openBills > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800" title="Open bills (occupied tables)">
                    {openBills}
                  </span>
                )}
                {pendingBills > 0 && (
                  <span className="rounded-full bg-red-100 px-1.5 text-[11px] font-semibold text-red-700" title="Finalized bills awaiting payment / new session">
                    {pendingBills}
                  </span>
                )}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="space-y-1 border-t border-zinc-100 p-3">
      {screens.map(({ href, label, icon: Icon }) => (
        <a key={href} href={href} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
          <Icon className="size-4 text-zinc-400" />
          <span className="flex-1">{label}</span>
          <ExternalLink className="size-3.5 text-zinc-300" />
        </a>
      ))}
      <button
        type="button"
        onClick={() => {
          const next = !sound;
          setSound(next);
          storage.set("rm_admin_sound", next);
        }}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100"
      >
        {sound ? <Bell className="size-4 text-zinc-400" /> : <BellOff className="size-4 text-zinc-400" />}
        New-order sound: {sound ? "On" : "Off"}
      </button>
      <button type="button" onClick={logout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100">
        <LogOut className="size-4 text-zinc-400" /> Sign out
      </button>
    </div>
  );

  const brand = (
    <div className="flex items-center gap-3 px-5 py-4">
      <span className="flex size-9 items-center justify-center rounded-lg bg-orange-600 text-white">
        <UtensilsCrossed className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-zinc-900">{restaurant}</p>
        <p className="text-xs text-zinc-500">Admin panel</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-white lg:flex print:hidden">
        {brand}
        {nav}
        {footer}
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-zinc-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden print:hidden">
        <button type="button" onClick={() => setDrawer(true)} className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-zinc-100" aria-label="Open navigation">
          <MenuIcon className="size-5" />
        </button>
        <span className="truncate font-semibold">{restaurant}</span>
        {openBills + pendingBills > 0 && (
          <Link href="/admin/billing" className="ml-auto rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
            {openBills + pendingBills} active bills
          </Link>
        )}
      </header>
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div className="absolute inset-0 bg-zinc-950/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 40 }}
              className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-xl"
            >
              <div className="flex items-center justify-between pr-3">
                {brand}
                <button type="button" onClick={() => setDrawer(false)} className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-zinc-100" aria-label="Close navigation">
                  <X className="size-5" />
                </button>
              </div>
              {nav}
              {footer}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <main className="lg:pl-64 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">{children}</div>
      </main>
    </div>
  );
}
