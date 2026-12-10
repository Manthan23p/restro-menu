"use client";

import { Bell, BellOff, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/admin/ui";
import { signOut, useSession } from "@/lib/session";
import type { Role, Session } from "@/lib/types";
import { Checking, SignedOut, WrongRole } from "./Gate";

type Screen = Exclude<Role, "Admin">;

/**
 * One full-height screen per staff role (cashier, kitchen, waiter): a slim top bar and the work area, no
 * navigation. The admin may open every screen from the admin panel, in a new tab: there it is only that screen,
 * with no way into the admin panel and no sign-out (which would end the admin's own session).
 */
export function StaffShell({
  screen,
  icon,
  sound,
  children,
}: {
  screen: Screen;
  icon: ReactNode;
  /** Shows a sound on/off button in the top bar. */
  sound?: { on: boolean; toggle: () => void };
  children: (session: Session) => ReactNode;
}) {
  const { state } = useSession();
  const router = useRouter();

  if (state.status === "checking") return <Checking />;
  if (state.status === "signed-out") return <SignedOut />;
  const { session } = state;
  const isAdmin = session.role === "Admin";
  if (session.role !== screen && !isAdmin)
    return <WrongRole role={session.role} screen={screen.toLowerCase()} />;

  return (
    <ToastProvider>
      <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-zinc-900 px-4 py-2.5 text-white print:hidden">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-orange-600">
            {icon}
          </span>
          <div className="min-w-0 leading-tight">
            <p className="text-lg font-bold">{screen}</p>
            <p className="truncate text-xs text-zinc-400">
              {session.restaurantName}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            {!isAdmin && (
              <span className="hidden rounded-full bg-white/10 px-3 py-1 text-sm sm:inline">
                {session.name}
              </span>
            )}
            {sound && (
              <button
                type="button"
                onClick={sound.toggle}
                className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-white/10"
                aria-label={
                  sound.on
                    ? "Turn new-order sound off"
                    : "Turn new-order sound on"
                }
                title={sound.on ? "Sound on" : "Sound off"}
              >
                {sound.on ? (
                  <Bell className="size-5" />
                ) : (
                  <BellOff className="size-5 text-zinc-400" />
                )}
              </button>
            )}
            {!isAdmin && (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  router.replace("/");
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm hover:bg-white/10"
              >
                <LogOut className="size-4" />{" "}
                <span className="hidden sm:inline">Sign out</span>
              </button>
            )}
          </div>
        </header>
        <main className="flex-1 p-3 sm:p-5">{children(session)}</main>
      </div>
    </ToastProvider>
  );
}
