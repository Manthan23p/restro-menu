"use client";

import { CheckCheck, ConciergeBell, HandPlatter, Loader2 } from "lucide-react";
import { useState } from "react";
import { ErrorBanner, useToast } from "@/components/admin/ui";
import { api, errorMessage } from "@/lib/api";
import { count, tableLabel } from "@/lib/format";
import type { KitchenOrder } from "@/lib/types";
import { OrderCard } from "./OrderCard";
import { useBoard } from "./useBoard";

/**
 * The waiter's only screen: food the kitchen marked ready, longest waiting first. A ready order shows "Take" (the
 * waiter is carrying it to the table); a taken order shows "Served", which finishes it.
 */
export function WaiterBoard({ sound }: { sound: boolean }) {
  const { data, error, loading, reload, setData, now } = useBoard("/api/admin/waiter/orders", sound);
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);

  async function take(order: KitchenOrder) {
    setBusy(order.id);
    try {
      const updated = await api.post<KitchenOrder>(`/api/admin/waiter/orders/${order.id}/take`);
      setData((data ?? []).map((o) => (o.id === order.id ? updated : o)));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      void reload();
    }
  }

  async function served(order: KitchenOrder) {
    setBusy(order.id);
    try {
      await api.post(`/api/admin/waiter/orders/${order.id}/served`);
      setData((data ?? []).filter((o) => o.id !== order.id));
      toast.success(`${tableLabel(order.tableNumber)} served`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      void reload();
    }
  }

  if (error && !data) return <ErrorBanner message={error} onRetry={reload} />;
  if (loading || !data) return <Loader2 className="mx-auto mt-24 size-8 animate-spin text-zinc-400" />;

  if (data.length === 0) {
    return (
      <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 text-center text-zinc-500">
        <ConciergeBell className="size-16 text-zinc-300" strokeWidth={1.5} />
        <p className="text-2xl font-semibold text-zinc-700">Nothing to serve right now</p>
        <p>When the kitchen marks food ready, it appears here.</p>
      </div>
    );
  }

  const waiting = data.filter((o) => o.kitchenStatus === "Ready").length;
  const onTheWay = data.length - waiting;

  return (
    <>
      <p className="mb-3 text-sm font-medium text-zinc-600">
        {count(waiting, "order")} to take · {onTheWay} on the way · longest waiting first
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {data.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            waitingSince={order.readyAt}
            now={now}
            stage={
              order.kitchenStatus === "Ready"
                ? { label: "Ready in kitchen", className: "bg-amber-100 text-amber-900" }
                : { label: "On the way to table", className: "bg-sky-100 text-sky-900" }
            }
            action={
              order.kitchenStatus === "Ready" ? (
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => void take(order)}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-lg font-bold text-zinc-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60"
                >
                  {busy === order.id ? <Loader2 className="size-6 animate-spin" /> : <HandPlatter className="size-6" strokeWidth={2.5} />}
                  Take
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => void served(order)}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-sky-600 text-lg font-bold text-white shadow-sm transition hover:bg-sky-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {busy === order.id ? <Loader2 className="size-6 animate-spin" /> : <CheckCheck className="size-6" strokeWidth={2.5} />}
                  Served
                </button>
              )
            }
          />
        ))}
      </div>
    </>
  );
}
