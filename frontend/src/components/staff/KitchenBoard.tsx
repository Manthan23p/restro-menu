"use client";

import { Check, ChefHat, Flame, Loader2 } from "lucide-react";
import { useState } from "react";
import { ErrorBanner, useToast } from "@/components/admin/ui";
import { api, errorMessage } from "@/lib/api";
import { count, tableLabel } from "@/lib/format";
import type { KitchenOrder } from "@/lib/types";
import { OrderCard } from "./OrderCard";
import { useBoard } from "./useBoard";

/**
 * The kitchen's only screen: every order still to cook, oldest first. A new order shows "Accept", which moves it to
 * in progress; an order in progress shows "Ready", which sends it to the waiter. A mistaken "Ready" can be undone
 * from the toast for a few seconds.
 */
export function KitchenBoard({ sound }: { sound: boolean }) {
  const { data, error, loading, reload, setData, now } = useBoard("/api/admin/kitchen/orders", sound);
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);

  async function undo(order: KitchenOrder) {
    try {
      await api.post(`/api/admin/kitchen/orders/${order.id}/undo-ready`);
      toast.info(`${tableLabel(order.tableNumber)} is back on the list`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      void reload();
    }
  }

  async function accept(order: KitchenOrder) {
    setBusy(order.id);
    try {
      const updated = await api.post<KitchenOrder>(`/api/admin/kitchen/orders/${order.id}/accept`);
      setData((data ?? []).map((o) => (o.id === order.id ? updated : o)));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      void reload();
    }
  }

  async function ready(order: KitchenOrder) {
    setBusy(order.id);
    try {
      await api.post(`/api/admin/kitchen/orders/${order.id}/ready`);
      setData((data ?? []).filter((o) => o.id !== order.id));
      toast.success(`${tableLabel(order.tableNumber)} is ready for the waiter`, { label: "Undo", onClick: () => void undo(order) });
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
        <ChefHat className="size-16 text-zinc-300" strokeWidth={1.5} />
        <p className="text-2xl font-semibold text-zinc-700">All caught up</p>
        <p>New orders appear here automatically.</p>
      </div>
    );
  }

  const fresh = data.filter((o) => o.kitchenStatus === "New").length;
  const inProgress = data.length - fresh;

  return (
    <>
      <p className="mb-3 text-sm font-medium text-zinc-600">
        {count(fresh, "new order")} · {inProgress} in progress · oldest first
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {data.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            waitingSince={order.placedAt}
            now={now}
            stage={
              order.kitchenStatus === "New"
                ? { label: "New order", className: "bg-amber-100 text-amber-900" }
                : { label: "In progress", className: "bg-emerald-100 text-emerald-900" }
            }
            action={
              order.kitchenStatus === "New" ? (
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => void accept(order)}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-lg font-bold text-zinc-950 shadow-sm transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-60"
                >
                  {busy === order.id ? <Loader2 className="size-6 animate-spin" /> : <Flame className="size-6" strokeWidth={2.5} />}
                  Accept
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy === order.id}
                  onClick={() => void ready(order)}
                  className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-lg font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {busy === order.id ? <Loader2 className="size-6 animate-spin" /> : <Check className="size-6" strokeWidth={3} />}
                  Ready
                </button>
              )
            }
          />
        ))}
      </div>
    </>
  );
}
