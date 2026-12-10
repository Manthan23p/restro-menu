"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Eye, Loader2, QrCode, ReceiptText, RefreshCw, ShoppingBag } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useCart } from "@/lib/cart";
import { money, tableLabel } from "@/lib/format";
import { getTheme } from "@/lib/themes";
import type { PublicMenu, PublicMenuItem, PublicTable, TableOrders, ThemeKey } from "@/lib/types";
import { cn, useHydrated } from "@/lib/utils";
import { CheckoutSheet, type CheckoutLine } from "./CheckoutSheet";
import { MenuBook } from "./MenuBook";
import { CategoryPage, CoverPage } from "./MenuPages";
import { MyOrdersSheet } from "./MyOrdersSheet";

const MENU_REFRESH_MS = 20_000;
const ORDERS_REFRESH_MS = 5_000;

type Props =
  /** Opened from a table's QR code: the menu belongs to that one table. */
  | { tableToken: string; previewTheme?: undefined }
  /** Theme preview for staff: the same menu, ordering disabled. */
  | { previewTheme: ThemeKey; tableToken?: undefined };

/** A full-screen message in the menu's look (invalid QR code, menu not open yet, connection problem). */
function MenuNotice({ icon, title, message, onRetry }: { icon?: ReactNode; title: string; message: string; onRetry?: () => void }) {
  return (
    <div data-theme="modern-minimal" className="menu-root flex h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      {icon}
      <p className="text-lg font-semibold">{title}</p>
      <p className="max-w-sm text-sm text-m-muted">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-full bg-m-accent px-5 py-2.5 text-sm font-semibold text-m-accent-contrast"
        >
          <RefreshCw className="size-4" /> Try again
        </button>
      )}
    </div>
  );
}

export default function CustomerMenu({ tableToken, previewTheme }: Props) {
  const hydrated = useHydrated();
  const [menu, setMenu] = useState<PublicMenu | null>(null);
  const [menuError, setMenuError] = useState<ApiError | null>(null);
  const [table, setTable] = useState<PublicTable | null>(null);
  const [tableError, setTableError] = useState<ApiError | null>(null);
  const [tableOrders, setTableOrders] = useState<TableOrders | null>(null);
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState(1);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutKey, setCheckoutKey] = useState(0);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const preview = previewTheme !== undefined;
  const cart = useCart({ persist: !preview });
  const tabsRef = useRef<HTMLDivElement>(null);

  const asApiError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(0, errorMessage(e)));

  const loadMenu = useCallback(async () => {
    try {
      setMenu(await api.get<PublicMenu>("/api/menu"));
      setMenuError(null);
    } catch (e) {
      setMenuError(asApiError(e));
    }
  }, []);

  const loadTable = useCallback(async () => {
    if (!tableToken) return;
    try {
      setTable(await api.get<PublicTable>(`/api/tables/${encodeURIComponent(tableToken)}`));
      setTableError(null);
    } catch (e) {
      setTableError(asApiError(e));
    }
  }, [tableToken]);

  const loadOrders = useCallback(async () => {
    if (!tableToken) return;
    try {
      setTableOrders(await api.get<TableOrders>(`/api/tables/${encodeURIComponent(tableToken)}/orders`));
    } catch {
      /* the sheet keeps the last list; the table check above reports an invalid QR code */
    }
  }, [tableToken]);

  // Initial load, then keep prices, availability, the theme and the table's orders fresh.
  useEffect(() => {
    const first = setTimeout(() => {
      void loadMenu();
      void loadTable();
      void loadOrders();
    }, 0);
    const menuTimer = setInterval(() => void loadMenu(), MENU_REFRESH_MS);
    const ordersTimer = setInterval(() => {
      if (document.visibilityState === "visible") void loadOrders();
    }, ORDERS_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      void loadMenu();
      void loadTable();
      void loadOrders();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(menuTimer);
      clearInterval(ordersTimer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadMenu, loadTable, loadOrders]);

  const categories = useMemo(() => menu?.categories ?? [], [menu]);
  const totalPages = categories.length + 1; // cover + one page per category
  const current = Math.min(page, totalPages - 1);
  const theme = getTheme(previewTheme ?? menu?.restaurant.themeKey);
  const currency = menu?.restaurant.currencySymbol ?? "₹";

  const goTo = useCallback(
    (target: number) => {
      const next = Math.max(0, Math.min(totalPages - 1, target));
      if (next === current) return;
      setDirection(next > current ? 1 : -1);
      setPage(next);
    },
    [current, totalPages],
  );

  // Keyboard page turning (desktop).
  useEffect(() => {
    if (checkoutOpen || ordersOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key === "ArrowRight") goTo(current + 1);
      if (e.key === "ArrowLeft") goTo(current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, current, checkoutOpen, ordersOpen]);

  // Keep the active category chip in view. Only the chip row is scrolled: scrollIntoView would also scroll every
  // ancestor, including the admin's preview frame around this page, pushing the whole menu sideways.
  useEffect(() => {
    const row = tabsRef.current;
    const el = row?.querySelector<HTMLElement>(`[data-page="${current}"]`);
    if (!row || !el) return;
    const a = row.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    row.scrollTo({ left: row.scrollLeft + (b.left + b.width / 2) - (a.left + a.width / 2), behavior: "smooth" });
  }, [current]);

  // Selections are validated against the live menu: removed/unavailable items never reach checkout.
  const itemIndex = useMemo(() => {
    const map = new Map<number, PublicMenuItem>();
    for (const c of categories) for (const i of c.items) map.set(i.id, i);
    return map;
  }, [categories]);

  const lines: CheckoutLine[] = useMemo(
    () =>
      Object.entries(cart.items)
        .map(([id, qty]) => ({ item: itemIndex.get(Number(id)), qty }))
        .filter((l): l is CheckoutLine => !!l.item && l.item.isAvailable && l.qty > 0),
    [cart.items, itemIndex],
  );
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);
  const totalAmount = lines.reduce((s, l) => s + l.qty * l.item.price, 0);

  const handlePlaced = useCallback(() => {
    cart.clear();
    void loadOrders();
  }, [cart, loadOrders]);

  // An unknown, regenerated or deleted QR code: nothing else on this page is useful.
  if (tableError?.code === "table_not_found") {
    return (
      <MenuNotice
        icon={<QrCode className="size-12 text-m-muted" />}
        title="This QR code isn't valid anymore"
        message="Please ask the restaurant staff for help, or scan the QR code on your table again."
      />
    );
  }

  if (menuError?.code === "menu_not_ready") {
    return <MenuNotice title="The menu isn't open yet" message="The restaurant is still setting things up. Please check back soon." />;
  }

  const waitingForTable = tableToken !== undefined && !table;
  if (!hydrated || !menu || waitingForTable) {
    const failure = menuError ?? tableError;
    if (failure) {
      return (
        <MenuNotice
          title="We couldn't load the menu."
          message={failure.message}
          onRetry={() => {
            void loadMenu();
            void loadTable();
          }}
        />
      );
    }
    return (
      <div data-theme="modern-minimal" className="menu-root flex h-dvh items-center justify-center">
        <Loader2 className="size-8 animate-spin text-m-muted" aria-label="Loading menu" />
      </div>
    );
  }

  const restaurant = menu.restaurant;
  const activeOrders = tableOrders?.orders.filter((o) => o.status === "Placed").length ?? 0;
  const billLocked = tableOrders?.billStatus === "Finalized";
  // Why ordering is paused for this table right now, if it is.
  const orderingBlocked = table
    ? !table.isActive
      ? `${tableLabel(table.tableNumber)} isn't taking orders right now. Please ask the staff.`
      : billLocked
        ? "Your bill has been printed. Please ask the staff if you'd like to order more."
        : null
    : null;
  const category = current > 0 ? categories[current - 1] : null;
  const prevLabel = current === 1 ? "Cover" : current > 1 ? categories[current - 2].name : null;
  const nextLabel = current < totalPages - 1 ? categories[current].name : null;

  return (
    <div data-theme={theme.key} className="menu-root flex h-dvh flex-col overflow-hidden">
      {preview && (
        <div className="flex items-center justify-center gap-2 bg-black px-3 py-1.5 text-xs font-medium text-white">
          <Eye className="size-3.5" /> Theme preview: {theme.name} — ordering is disabled in preview
        </div>
      )}
      {orderingBlocked && (
        <div role="status" className="bg-m-accent-soft px-4 py-2 text-center text-sm font-medium">
          {orderingBlocked}
        </div>
      )}

      {/* Top bar */}
      <header className="mx-auto flex w-full max-w-4xl items-center gap-3 px-4 pb-2 pt-3">
        <button type="button" onClick={() => goTo(0)} className="flex min-w-0 items-center gap-2.5 text-left">
          {restaurant.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={restaurant.logoUrl} alt="" className="size-9 rounded-full object-cover ring-2 ring-m-surface" />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-m-accent font-m-heading text-lg text-m-accent-contrast">
              {restaurant.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span className="menu-heading truncate text-lg">{restaurant.name}</span>
        </button>
        <div className="ml-auto flex items-center gap-2">
          {table && (
            <span className="shrink-0 rounded-full bg-m-accent px-3 py-1.5 text-sm font-semibold tabular-nums text-m-accent-contrast">
              {tableLabel(table.tableNumber)}
            </span>
          )}
          {table && (
            <button
              type="button"
              onClick={() => {
                setOrdersOpen(true);
                void loadOrders();
              }}
              className="relative inline-flex items-center gap-1.5 rounded-full border border-m-border bg-m-surface px-3 py-1.5 text-sm font-medium transition hover:border-m-accent"
            >
              <ReceiptText className="size-4" />
              <span className="hidden sm:inline">My orders</span>
              {activeOrders > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-m-accent px-1 text-[11px] font-bold text-m-accent-contrast">
                  {activeOrders}
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Category chips: quick jump to any page */}
      <div ref={tabsRef} className="no-scrollbar mx-auto flex w-full max-w-4xl gap-2 overflow-x-auto px-4 pb-3" role="tablist" aria-label="Menu sections">
        {categories.map((c, i) => {
          const active = current === i + 1;
          const count = c.items.reduce((s, it) => s + (cart.items[it.id] ?? 0), 0);
          return (
            <button
              key={c.id}
              data-page={i + 1}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => goTo(i + 1)}
              className={cn(
                "relative inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                active ? "border-m-accent bg-m-accent text-m-accent-contrast" : "border-m-border bg-m-surface text-m-text hover:border-m-accent",
              )}
            >
              <span aria-hidden>{c.icon || "🍽️"}</span>
              {c.name}
              {count > 0 && (
                <span className={cn("ml-0.5 rounded-full px-1.5 text-[11px] font-bold", active ? "bg-m-accent-contrast text-m-accent" : "bg-m-accent text-m-accent-contrast")}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* The book */}
      <main className="relative mx-auto min-h-0 w-full max-w-4xl flex-1 px-3 sm:px-6">
        <div className="relative h-full">
          {categories.length === 0 ? (
            <div className="menu-page flex h-full items-center justify-center rounded-m p-8 text-center text-m-muted">
              Our menu is being updated. Please check back in a moment.
            </div>
          ) : (
            <MenuBook pageKey={category ? `c-${category.id}` : "cover"} direction={direction} onNext={() => goTo(current + 1)} onPrev={() => goTo(current - 1)}>
              {category ? (
                <CategoryPage
                  category={category}
                  pageNumber={current + 1}
                  theme={theme}
                  currency={currency}
                  cart={cart.items}
                  onSetQty={cart.setQty}
                />
              ) : (
                <CoverPage restaurant={restaurant} categories={categories} theme={theme} onOpen={() => goTo(1)} onJump={goTo} />
              )}
            </MenuBook>
          )}
        </div>
      </main>

      {/* Page navigation */}
      <nav className="mx-auto flex w-full max-w-4xl items-center gap-2 px-3 py-2.5 sm:px-6" aria-label="Page navigation">
        <button
          type="button"
          onClick={() => goTo(current - 1)}
          disabled={current === 0}
          className="inline-flex min-w-0 max-w-[38%] items-center gap-1 rounded-full border border-m-border bg-m-surface py-2 pl-2 pr-3.5 text-sm font-medium transition hover:border-m-accent disabled:opacity-35"
          aria-label="Previous page"
        >
          <ChevronLeft className="size-5 shrink-0" />
          <span className="truncate">{prevLabel ?? "Previous"}</span>
        </button>
        <div className="flex flex-1 flex-col items-center gap-1" aria-live="polite">
          <span className="text-xs font-medium tabular-nums text-m-muted">
            Page {current + 1} of {totalPages}
          </span>
          {totalPages <= 14 && (
            <div className="flex gap-1.5">
              {Array.from({ length: totalPages }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={`Go to page ${i + 1}`}
                  className={cn("h-1.5 rounded-full transition-all duration-300", i === current ? "w-5 bg-m-accent" : "w-1.5 bg-m-border hover:bg-m-muted")}
                />
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => goTo(current + 1)}
          disabled={current >= totalPages - 1}
          className="inline-flex min-w-0 max-w-[38%] items-center gap-1 rounded-full border border-m-border bg-m-accent py-2 pl-3.5 pr-2 text-sm font-medium text-m-accent-contrast transition disabled:border-m-border disabled:bg-m-surface disabled:text-m-text disabled:opacity-35"
          aria-label="Next page"
        >
          <span className="truncate">{nextLabel ?? "Next"}</span>
          <ChevronRight className="size-5 shrink-0" />
        </button>
      </nav>

      {/* Floating order summary */}
      <AnimatePresence>
        {lines.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            className="mx-auto w-full max-w-4xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
          >
            <div className="flex items-center gap-3 rounded-[calc(var(--m-radius)+6px)] bg-m-text p-2 pl-4 text-m-page shadow-2xl">
              <div className="relative">
                <ShoppingBag className="size-6" />
                <motion.span
                  key={totalQty}
                  initial={{ scale: 1.6 }}
                  animate={{ scale: 1 }}
                  className="absolute -right-2 -top-2 inline-flex min-w-5 items-center justify-center rounded-full bg-m-accent px-1 text-[11px] font-bold text-m-accent-contrast"
                >
                  {totalQty}
                </motion.span>
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-xs opacity-75">
                  {lines.length} {lines.length === 1 ? "item" : "items"} · {totalQty} qty
                </div>
                <div className="text-lg font-semibold tabular-nums">
                  {money(totalAmount, currency)} <span className="text-xs font-normal opacity-70">+ taxes</span>
                </div>
              </div>
              <button
                type="button"
                disabled={preview || !!orderingBlocked}
                onClick={() => {
                  setCheckoutKey((k) => k + 1);
                  setCheckoutOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-[calc(var(--m-radius)+2px)] bg-m-accent px-4 py-3 text-sm font-bold text-m-accent-contrast transition active:scale-95 disabled:opacity-50"
              >
                Proceed to Order <ChevronRight className="size-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {table && tableToken && (
        <>
          <CheckoutSheet
            key={checkoutKey}
            open={checkoutOpen}
            onClose={() => setCheckoutOpen(false)}
            lines={lines}
            table={table}
            tableToken={tableToken}
            currency={currency}
            onSetQty={cart.setQty}
            onPlaced={handlePlaced}
            onMenuStale={() => void loadMenu()}
            onTableChanged={() => {
              void loadTable();
              void loadOrders();
            }}
          />
          <MyOrdersSheet
            open={ordersOpen}
            onClose={() => setOrdersOpen(false)}
            table={table}
            data={tableOrders}
            currency={currency}
            taxLabel={restaurant.taxLabel}
          />
        </>
      )}
    </div>
  );
}
