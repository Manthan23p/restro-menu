"use client";

import { ExternalLink, History, Printer, Search } from "lucide-react";
import { useState } from "react";
import { Badge, Card, DataTable, EmptyState, ErrorBanner, IconButton, Input, LoadingBlock, PageHeader, Pagination, Select } from "@/components/admin/ui";
import { qs } from "@/lib/api";
import { addDays, dateTime, isoDay, money, paymentMethodLabel, tableLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { openReceipt, printReceipt } from "@/lib/print";
import type { BillHistory, PagedResult, RestaurantTable, Settings } from "@/lib/types";

export default function BillHistoryPage() {
  const [from, setFrom] = useState(() => isoDay(addDays(new Date(), -29)));
  const [to, setTo] = useState(() => isoDay());
  const [tableId, setTableId] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const bills = useApi<PagedResult<BillHistory>>(`/api/admin/bills/history${qs({ from, to, tableId, search: search.trim(), page, pageSize: 25 })}`, { pollMs: 10_000 });
  const tables = useApi<RestaurantTable[]>("/api/admin/tables");
  const settings = useApi<Settings>("/api/admin/settings");
  const c = settings.data?.currencySymbol ?? "₹";

  return (
    <>
      <PageHeader title="Bill history" description="All finalized bills. Reprint any receipt." />
      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-zinc-500">
            From
            <Input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="mt-1 w-40" />
          </label>
          <label className="text-xs text-zinc-500">
            To
            <Input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); setPage(1); }} className="mt-1 w-40" />
          </label>
          <Select value={tableId} onChange={(e) => { setTableId(e.target.value); setPage(1); }} className="w-auto min-w-36">
            <option value="">All tables</option>
            {tables.data?.map((t) => <option key={t.id} value={t.id}>{tableLabel(t.tableNumber)}</option>)}
          </Select>
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Bill number or table no." className="pl-9" />
          </div>
        </div>
      </Card>

      {bills.error && !bills.data && <ErrorBanner message={bills.error} onRetry={bills.reload} />}
      {bills.loading && <LoadingBlock />}
      {bills.data && (
        <Card>
          {bills.data.items.length === 0 ? (
            <EmptyState icon={<History className="size-10" />} title="No bills in this period" />
          ) : (
            <DataTable>
              <thead>
                <tr>
                  <th>Bill no.</th>
                  <th>Table</th>
                  <th>Finalized</th>
                  <th className="text-right">Orders</th>
                  <th className="text-right">Discount</th>
                  <th className="text-right">Tax</th>
                  <th className="text-right">Total</th>
                  <th>Payment</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {bills.data.items.map((b) => (
                  <tr key={b.id}>
                    <td className="font-mono font-medium">{b.billNumber}</td>
                    <td>{tableLabel(b.tableNumber)}</td>
                    <td className="text-zinc-500">{dateTime(b.finalizedAt)}</td>
                    <td className="text-right tabular-nums">{b.orderCount}</td>
                    <td className="text-right tabular-nums">{b.discountAmount > 0 ? money(b.discountAmount, c, { fixed: true }) : "—"}</td>
                    <td className="text-right tabular-nums">{money(b.taxAmount, c, { fixed: true })}</td>
                    <td className="text-right font-semibold tabular-nums">{money(b.grandTotal, c, { fixed: true })}</td>
                    <td>
                      {b.paymentStatus === "Paid" ? (
                        <Badge tone="green">Paid{b.paymentMethod ? ` · ${paymentMethodLabel[b.paymentMethod]}` : ""}</Badge>
                      ) : (
                        <Badge tone="red">Unpaid</Badge>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-right">
                      <IconButton label="Reprint receipt" onClick={() => printReceipt(b.id)}><Printer className="size-4" /></IconButton>
                      <IconButton label="Open receipt" onClick={() => openReceipt(b.id)}><ExternalLink className="size-4" /></IconButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
          <Pagination page={bills.data.page} pageSize={bills.data.pageSize} total={bills.data.total} onPage={setPage} />
        </Card>
      )}
    </>
  );
}
