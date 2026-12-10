"use client";

import { Clock, StickyNote } from "lucide-react";
import type { ReactNode } from "react";
import { DietIcon } from "@/components/menu/MenuBits";
import { tableLabel } from "@/lib/format";
import type { KitchenOrder } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Minutes since `iso`, against a clock the board refreshes (never read during render). */
export function minutesSince(iso: string | null, now: number): number {
  return iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000)) : 0;
}

/**
 * One order on the kitchen or waiter screen: the table in large type, what to cook or carry, how long it has
 * been waiting (amber after 10 minutes, red after 20), the step it is at, and a single large action button.
 */
export function OrderCard({
  order,
  waitingSince,
  now,
  stage,
  action,
}: {
  order: KitchenOrder;
  waitingSince: string | null;
  now: number;
  /** The step the order is at, e.g. "New order" or "In progress", with its strip colours. */
  stage: { label: string; className: string };
  action: ReactNode;
}) {
  const minutes = minutesSince(waitingSince, now);
  const late = minutes >= 20 ? "late" : minutes >= 10 ? "slow" : "ok";

  return (
    <article
      className={cn(
        "flex flex-col rounded-2xl border-2 bg-white shadow-sm",
        late === "late" ? "border-red-400" : late === "slow" ? "border-amber-300" : "border-transparent",
      )}
    >
      <p className={cn("rounded-t-[14px] px-4 py-1.5 text-xs font-bold uppercase tracking-wider", stage.className)}>{stage.label}</p>
      <header className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 pb-3 pt-4">
        <div>
          <h2 className="text-3xl font-black tabular-nums tracking-tight">{tableLabel(order.tableNumber)}</h2>
          <p className="text-sm text-zinc-500">
            {order.tableName && <>{order.tableName} · </>}
            <span className="font-mono">{order.orderReference}</span>
          </p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums",
            late === "late" ? "bg-red-100 text-red-800" : late === "slow" ? "bg-amber-100 text-amber-900" : "bg-zinc-100 text-zinc-700",
          )}
        >
          <Clock className="size-3.5" /> {minutes < 1 ? "now" : `${minutes} min`}
        </span>
      </header>

      <ul className="flex-1 space-y-2 px-4 py-3">
        {order.items.map((item, i) => (
          <li key={`${item.itemName}-${i}`} className="flex items-center gap-3 text-lg leading-snug">
            <span className="min-w-9 rounded-lg bg-zinc-900 px-2 py-0.5 text-center font-bold tabular-nums text-white">{item.quantity}×</span>
            <span className="flex-1 font-medium">{item.itemName}</span>
            <DietIcon type={item.dietType} />
          </li>
        ))}
      </ul>

      {order.note && (
        <p className="mx-4 mb-3 flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-base font-medium text-amber-900">
          <StickyNote className="mt-0.5 size-4 shrink-0" /> {order.note}
        </p>
      )}

      <div className="p-3 pt-0">{action}</div>
    </article>
  );
}
