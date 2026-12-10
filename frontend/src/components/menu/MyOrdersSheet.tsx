"use client";

import { CheckCircle2, ChefHat, Clock, Footprints, Loader2, ReceiptText, Utensils } from "lucide-react";
import { money, tableLabel, time } from "@/lib/format";
import type { KitchenStatus, PublicTable, TableOrder, TableOrders } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Sheet } from "./Sheet";

const PROGRESS: Record<KitchenStatus, { label: string; icon: typeof ChefHat }> = {
  New: { label: "Sent to the kitchen", icon: Clock },
  Preparing: { label: "Being prepared", icon: ChefHat },
  Ready: { label: "Ready", icon: Utensils },
  Taken: { label: "On its way to you", icon: Footprints },
  Served: { label: "Served", icon: CheckCircle2 },
};

function OrderState({ order }: { order: TableOrder }) {
  if (order.status === "Cancelled") return <span className="text-red-600">Cancelled by staff</span>;
  const { label, icon: Icon } = PROGRESS[order.kitchenStatus];
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-medium", order.kitchenStatus === "Served" ? "text-m-muted" : "text-m-accent")}>
      <Icon className="size-3.5" /> {label}
    </span>
  );
}

/**
 * Everything ordered on this table's current bill, from any phone at the table, with live kitchen progress.
 * It empties when staff open a new session, so the next guests never see the previous table's orders.
 */
export function MyOrdersSheet({
  open,
  onClose,
  table,
  data,
  currency,
  taxLabel,
}: {
  open: boolean;
  onClose: () => void;
  table: PublicTable;
  data: TableOrders | null;
  currency: string;
  taxLabel: string;
}) {
  const orders = data?.orders ?? [];

  return (
    <Sheet open={open} onClose={onClose} title={`My orders · ${tableLabel(table.tableNumber)}`}>
      {!data ? (
        <Loader2 className="mx-auto my-10 size-6 animate-spin text-m-muted" />
      ) : orders.length === 0 ? (
        <div className="py-10 text-center text-sm text-m-muted">
          <ReceiptText className="mx-auto mb-3 size-10 opacity-50" />
          Orders placed at this table will appear here.
        </div>
      ) : (
        <div className="space-y-4">
          {data.billStatus === "Finalized" ? (
            <div className="rounded-m bg-m-accent-soft p-4 text-sm">
              <p className="font-semibold">
                {data.paymentStatus === "Paid" ? "Bill paid — thank you!" : "Your bill is ready. Please pay at the counter."}
              </p>
              <p className="mt-1 flex justify-between tabular-nums">
                <span>{data.billNumber}</span>
                <span className="font-semibold">{data.grandTotal !== null && money(data.grandTotal, currency)}</span>
              </p>
            </div>
          ) : (
            <div className="flex items-baseline justify-between rounded-m bg-m-surface-2 px-4 py-3 text-sm">
              <span className="text-m-muted">Table total so far</span>
              <span className="tabular-nums">
                <span className="font-semibold">{money(data.subtotal, currency)}</span>
                <span className="text-xs text-m-muted"> + {taxLabel}</span>
              </span>
            </div>
          )}

          <ul className="space-y-3">
            {orders.map((o) => (
              <li key={o.orderReference} className={cn("rounded-m border border-m-border bg-m-surface p-4", o.status === "Cancelled" && "opacity-60")}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-base font-semibold tracking-wide">{o.orderReference}</div>
                    <div className="text-xs text-m-muted">
                      {time(o.placedAt)} · {o.totalQuantity} qty
                    </div>
                  </div>
                  <div className={cn("text-right font-semibold tabular-nums", o.status === "Cancelled" && "line-through")}>{money(o.subtotal, currency)}</div>
                </div>
                <div className="mt-2 text-xs">
                  <OrderState order={o} />
                </div>
                <p className="mt-2 text-xs text-m-muted">{o.items.map((i) => `${i.quantity}× ${i.itemName}`).join(", ")}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  );
}
