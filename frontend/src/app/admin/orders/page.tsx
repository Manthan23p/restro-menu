"use client";

import { ChevronDown, ClipboardList, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Input, LoadingBlock, PageHeader, Pagination, Select, useToast } from "@/components/admin/ui";
import { api, errorMessage, qs } from "@/lib/api";
import { addDays, count, dateTime, isoDay, money, tableLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Order, PagedResult, RestaurantTable, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { KITCHEN_STATUS } from "@/lib/status";

export default function OrdersPage() {
  const [from, setFrom] = useState(() => isoDay());
  const [to, setTo] = useState(() => isoDay());
  const [tableId, setTableId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const path = `/api/admin/orders${qs({ from, to, tableId, status, search: search.trim(), page, pageSize: 25 })}`;
  const orders = useApi<PagedResult<Order>>(path, { pollMs: 6_000 });
  const tables = useApi<RestaurantTable[]>("/api/admin/tables");
  const settings = useApi<Settings>("/api/admin/settings");
  const c = settings.data?.currencySymbol ?? "₹";

  function update<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  function toggle(id: number) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function cancel() {
    if (!cancelling) return;
    setBusy(true);
    try {
      await api.post(`/api/admin/orders/${cancelling.id}/cancel`);
      toast.success(`Order ${cancelling.orderReference} cancelled`);
      setCancelling(null);
      await orders.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Orders" description="Every order placed from the customer menu. Each belongs to its table's bill." />

      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-zinc-500">
            From
            <Input type="date" value={from} max={to} onChange={(e) => update(setFrom)(e.target.value)} className="mt-1 w-40" />
          </label>
          <label className="text-xs text-zinc-500">
            To
            <Input type="date" value={to} min={from} onChange={(e) => update(setTo)(e.target.value)} className="mt-1 w-40" />
          </label>
          <div className="flex gap-1 pb-0.5">
            <Button size="sm" variant="ghost" onClick={() => { setFrom(isoDay()); setTo(isoDay()); setPage(1); }}>Today</Button>
            <Button size="sm" variant="ghost" onClick={() => { setFrom(isoDay(addDays(new Date(), -6))); setTo(isoDay()); setPage(1); }}>7 days</Button>
          </div>
          <Select value={tableId} onChange={(e) => update(setTableId)(e.target.value)} className="w-auto min-w-36">
            <option value="">All tables</option>
            {tables.data?.map((t) => <option key={t.id} value={t.id}>{tableLabel(t.tableNumber)}</option>)}
          </Select>
          <Select value={status} onChange={(e) => update(setStatus)(e.target.value)} className="w-auto">
            <option value="">All statuses</option>
            <option value="Placed">Placed</option>
            <option value="Cancelled">Cancelled</option>
          </Select>
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input value={search} onChange={(e) => update(setSearch)(e.target.value)} placeholder="Order ref, bill no. or table no." className="pl-9" />
          </div>
        </div>
      </Card>

      {orders.error && !orders.data && <ErrorBanner message={orders.error} onRetry={orders.reload} />}
      {orders.loading && <LoadingBlock />}
      {orders.data && (
        <Card>
          {orders.data.items.length === 0 ? (
            <EmptyState icon={<ClipboardList className="size-10" />} title="No orders found" description="Try another date range or filter." />
          ) : (
            <ul className="divide-y divide-zinc-100">
              {orders.data.items.map((o) => {
                const open = expanded.has(o.id);
                return (
                  <li key={o.id}>
                    <button type="button" onClick={() => toggle(o.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-zinc-50">
                      <ChevronDown className={cn("size-4 text-zinc-400 transition", open && "rotate-180")} />
                      <span className="w-28 font-mono font-semibold">{o.orderReference}</span>
                      <span className="w-20 font-medium">{tableLabel(o.tableNumber)}</span>
                      <span className="text-sm text-zinc-500">{dateTime(o.placedAt)}</span>
                      <span className="text-sm text-zinc-500">{count(o.totalQuantity, "item")}</span>
                      <span className="ml-auto flex items-center gap-2">
                        {o.status === "Cancelled" ? (
                          <Badge tone="red">Cancelled</Badge>
                        ) : (
                          <Badge tone={KITCHEN_STATUS[o.kitchenStatus].tone}>{KITCHEN_STATUS[o.kitchenStatus].label}</Badge>
                        )}
                        {o.billStatus === "Open" ? <Badge tone="amber">Bill open</Badge> : <Badge tone="zinc">{o.billNumber ?? o.billStatus}</Badge>}
                        <span className="w-24 text-right font-semibold tabular-nums">{money(o.subtotal, c)}</span>
                      </span>
                    </button>
                    {open && (
                      <div className="bg-zinc-50/70 px-4 pb-4 pl-12">
                        <table className="w-full max-w-xl text-sm">
                          <thead>
                            <tr className="text-left text-xs uppercase text-zinc-500">
                              <th className="py-1.5 font-medium">Item</th>
                              <th className="py-1.5 text-right font-medium">Qty</th>
                              <th className="py-1.5 text-right font-medium">Price</th>
                              <th className="py-1.5 text-right font-medium">Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {o.items.map((i) => (
                              <tr key={`${i.menuItemId}-${i.itemName}`}>
                                <td className="py-1">{i.itemName}</td>
                                <td className="py-1 text-right tabular-nums">{i.quantity}</td>
                                <td className="py-1 text-right tabular-nums">{money(i.unitPrice, c, { fixed: true })}</td>
                                <td className="py-1 text-right tabular-nums">{money(i.lineTotal, c, { fixed: true })}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {o.note && <p className="mt-2 text-sm text-amber-800">Note: {o.note}</p>}
                        <div className="mt-3 flex gap-2">
                          <Link href={`/admin/billing?bill=${o.billId}`} className="inline-flex h-8 items-center rounded-lg border border-zinc-300 bg-white px-3 text-xs font-medium hover:bg-zinc-50">
                            View table bill
                          </Link>
                          {o.status === "Placed" && o.billStatus === "Open" && (
                            <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setCancelling(o)}>Cancel order</Button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <Pagination page={orders.data.page} pageSize={orders.data.pageSize} total={orders.data.total} onPage={setPage} />
        </Card>
      )}

      <ConfirmDialog
        open={!!cancelling}
        title="Cancel order?"
        confirmLabel="Cancel order"
        loading={busy}
        onCancel={() => setCancelling(null)}
        onConfirm={() => void cancel()}
        message={<p>Order <strong>{cancelling?.orderReference}</strong> will be removed from {cancelling && tableLabel(cancelling.tableNumber)}&apos;s bill.</p>}
      />
    </>
  );
}
