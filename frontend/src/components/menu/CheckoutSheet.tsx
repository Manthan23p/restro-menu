"use client";

import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, UtensilsCrossed } from "lucide-react";
import { useMemo, useState } from "react";
import { ApiError, api, errorMessage } from "@/lib/api";
import { money, sumMoney, tableLabel } from "@/lib/format";
import type { OrderConfirmation, PublicMenuItem, PublicTable } from "@/lib/types";
import { cn, uuid } from "@/lib/utils";
import { DietIcon, QuantityStepper } from "./MenuBits";
import { Sheet } from "./Sheet";

export interface CheckoutLine {
  item: PublicMenuItem;
  qty: number;
}

type Step = "review" | "done";

interface Props {
  open: boolean;
  onClose: () => void;
  lines: CheckoutLine[];
  /** The table whose QR code was scanned; orders can only go to this table. */
  table: PublicTable;
  tableToken: string;
  currency: string;
  onSetQty: (id: number, qty: number) => void;
  onPlaced: (confirmation: OrderConfirmation) => void;
  onMenuStale: () => void;
  /** The table's state changed under us (bill printed, table paused, QR code replaced): refresh it. */
  onTableChanged: () => void;
}

/**
 * Checkout flow: 1) review items/quantities/total for the scanned table, 2) Place Order → confirmation with the
 * order reference. The parent remounts this per opening (key), so every opening starts fresh with its own
 * idempotency key.
 */
export function CheckoutSheet(props: Props) {
  const { open, onClose, lines, table, tableToken, currency } = props;

  const [step, setStep] = useState<Step>("review");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; blocking: boolean } | null>(null);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [requestId] = useState(uuid);

  const subtotal = useMemo(() => sumMoney(...lines.map((l) => l.item.price * l.qty)), [lines]);
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);

  async function placeOrder() {
    if (lines.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.post<OrderConfirmation>("/api/orders", {
        tableToken,
        items: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })),
        note: note.trim() || null,
        clientRequestId: requestId,
      });
      setConfirmation(result);
      setStep("done");
      props.onPlaced(result);
    } catch (e) {
      if (e instanceof ApiError && (e.code === "bill_finalized" || e.code === "table_inactive" || e.code === "table_not_found")) {
        setError({ message: e.message, blocking: true });
        props.onTableChanged();
      } else if (e instanceof ApiError && e.code === "items_unavailable") {
        setError({ message: e.message, blocking: false });
        props.onMenuStale();
      } else {
        setError({ message: errorMessage(e), blocking: false });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const title = step === "review" ? "Review your order" : "Order placed";

  const footer =
    step === "review" ? (
      <div className="space-y-3">
        <div className="flex items-end justify-between">
          <div className="text-sm text-m-muted">
            {lines.length} {lines.length === 1 ? "item" : "items"} · {totalQty} qty
          </div>
          <div className="text-right">
            <div className="text-xs text-m-muted">Total</div>
            <div className="menu-heading text-2xl tabular-nums">{money(subtotal, currency)}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={placeOrder}
          disabled={submitting || lines.length === 0 || error?.blocking}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-m-accent py-3.5 text-base font-semibold text-m-accent-contrast shadow-lg transition active:scale-[0.98] disabled:opacity-50"
        >
          {submitting ? <Loader2 className="size-5 animate-spin" /> : <UtensilsCrossed className="size-5" />}
          {submitting ? "Placing order…" : `Place Order · ${tableLabel(table.tableNumber)}`}
        </button>
      </div>
    ) : step === "done" ? (
      <button
        type="button"
        onClick={onClose}
        className="w-full rounded-full bg-m-accent py-3.5 text-base font-semibold text-m-accent-contrast shadow-lg active:scale-[0.98]"
      >
        Order more
      </button>
    ) : null;

  return (
    <Sheet open={open} onClose={onClose} title={title} footer={footer} dismissible={!submitting}>
      {step === "review" && (
        <div className="space-y-5">
          <div className="rounded-m border border-m-border bg-m-surface px-4 py-3">
            <span className="block text-xs uppercase tracking-wider text-m-muted">Ordering for</span>
            <span className="menu-heading text-xl">
              {tableLabel(table.tableNumber)}
              {table.name && <span className="ml-2 text-sm font-normal text-m-muted">{table.name}</span>}
            </span>
          </div>

          {error && (
            <div role="alert" className={cn("flex gap-3 rounded-m p-3 text-sm", error.blocking ? "bg-red-50 text-red-900 ring-1 ring-red-200" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200")}>
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="font-semibold">{error.blocking ? "Please contact the restaurant staff" : "Could not place the order"}</p>
                <p className="mt-0.5">{error.message}</p>
              </div>
            </div>
          )}

          {lines.length === 0 ? (
            <p className="py-6 text-center text-sm text-m-muted">Your selection is empty. Close this and tick some dishes on the menu.</p>
          ) : (
            <ul className="divide-y divide-m-border">
              {lines.map(({ item, qty }) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <DietIcon type={item.dietType} />
                      <span className="truncate font-medium">{item.name}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-m-muted tabular-nums">{money(item.price, currency)} each</div>
                  </div>
                  <QuantityStepper value={qty} onChange={(q) => props.onSetQty(item.id, q)} name={item.name} size="sm" />
                  <div className="w-20 text-right font-semibold tabular-nums">{money(item.price * qty, currency)}</div>
                </li>
              ))}
            </ul>
          )}

          <label className="block">
            <span className="text-sm font-medium">Special requests <span className="font-normal text-m-muted">(optional)</span></span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              rows={2}
              placeholder="e.g. less spicy, no onions"
              className="mt-1.5 w-full resize-none rounded-m border border-m-border bg-m-surface px-3 py-2 text-sm outline-none placeholder:text-m-muted focus:border-m-accent"
            />
          </label>

          <dl className="space-y-1.5 rounded-m bg-m-surface-2 p-4 text-sm">
            <div className="flex justify-between"><dt className="text-m-muted">Items</dt><dd className="tabular-nums">{lines.length}</dd></div>
            <div className="flex justify-between"><dt className="text-m-muted">Total quantity</dt><dd className="tabular-nums">{totalQty}</dd></div>
            <div className="flex justify-between border-t border-m-border pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{money(subtotal, currency)}</dd></div>
          </dl>
          <p className="text-xs text-m-muted">Taxes and any discounts are added on your final bill. You can keep ordering — new orders are added to your table&apos;s bill.</p>
        </div>
      )}

      {step === "done" && confirmation && (
        <div className="py-2 text-center">
          <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 16 }}>
            <CheckCircle2 className="mx-auto size-16 text-m-accent" strokeWidth={1.75} />
          </motion.div>
          <h3 className="menu-heading mt-3 text-2xl">Thank you! Your order is in.</h3>
          <p className="mt-1 text-sm text-m-muted">It has been sent to the kitchen and added to your table&apos;s bill. Follow it under &ldquo;My orders&rdquo;.</p>
          <div className="mx-auto mt-5 inline-flex flex-col items-center rounded-m border-2 border-dashed border-m-accent px-6 py-3">
            <span className="text-xs uppercase tracking-[0.25em] text-m-muted">Order reference</span>
            <span className="menu-heading font-mono text-2xl tracking-wider">{confirmation.orderReference}</span>
            <span className="mt-1 text-sm">{tableLabel(confirmation.tableNumber)}</span>
          </div>
          <ul className="mt-5 divide-y divide-m-border rounded-m border border-m-border bg-m-surface text-left text-sm">
            {confirmation.items.map((l) => (
              <li key={`${l.menuItemId}-${l.itemName}`} className="flex justify-between gap-3 px-4 py-2">
                <span>{l.quantity} × {l.itemName}</span>
                <span className="tabular-nums">{money(l.lineTotal, currency)}</span>
              </li>
            ))}
            <li className="flex justify-between px-4 py-2 font-semibold">
              <span>Order total</span>
              <span className="tabular-nums">{money(confirmation.subtotal, currency)}</span>
            </li>
          </ul>
          {confirmation.ordersOnBill > 1 && (
            <p className="mt-3 text-xs text-m-muted">
              This is order #{confirmation.ordersOnBill} on {tableLabel(confirmation.tableNumber)}&apos;s bill (running total {money(confirmation.billRunningTotal, currency)} before taxes).
            </p>
          )}
          <button type="button" onClick={onClose} className="mt-4 inline-flex items-center gap-1 text-sm text-m-muted underline-offset-4 hover:underline">
            <ArrowLeft className="size-4" /> Back to the menu
          </button>
        </div>
      )}
    </Sheet>
  );
}
