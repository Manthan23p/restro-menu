"use client";

import { useState } from "react";
import { BarChart, RankBars } from "@/components/admin/BarChart";
import { Badge, Card, CardHeader, DataTable, EmptyState, ErrorBanner, Input, LoadingBlock, PageHeader, Segmented, Select, StatCard } from "@/components/admin/ui";
import { qs } from "@/lib/api";
import { addDays, count, dateTime, isoDay, longDate, money, shortDate, tableLabel } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { DailySalesReport, MonthlySummary, RestaurantTable, Settings, TableHistoryReport, TopItem } from "@/lib/types";
import { BarChart3, CalendarDays, IndianRupee, ReceiptText } from "lucide-react";

type Tab = "daily" | "monthly" | "items" | "tables";

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>("daily");
  const [from, setFrom] = useState(() => isoDay(addDays(new Date(), -29)));
  const [to, setTo] = useState(() => isoDay());
  const settings = useApi<Settings>("/api/admin/settings");
  const c = settings.data?.currencySymbol ?? "₹";

  return (
    <>
      <PageHeader title="Reports" description="Lightweight sales analytics. Sales are counted when a bill is finalized." />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "daily", label: "Daily sales" },
            { value: "monthly", label: "Monthly summary" },
            { value: "items", label: "Most ordered" },
            { value: "tables", label: "Table-wise billing" },
          ]}
        />
        {tab !== "monthly" && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-zinc-500">From<Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-40" /></label>
            <label className="text-xs text-zinc-500">To<Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="mt-1 w-40" /></label>
          </div>
        )}
      </div>
      {tab === "daily" && <DailyReport from={from} to={to} c={c} />}
      {tab === "monthly" && <MonthlyReport c={c} />}
      {tab === "items" && <TopItemsReport from={from} to={to} c={c} />}
      {tab === "tables" && <TablesReport from={from} to={to} c={c} />}
    </>
  );
}

function DailyReport({ from, to, c }: { from: string; to: string; c: string }) {
  const { data, error, loading, reload } = useApi<DailySalesReport>(`/api/admin/reports/daily${qs({ from, to })}`);
  if (error && !data) return <ErrorBanner message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock />;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total sales" value={money(data.totalSales, c)} icon={<IndianRupee className="size-5" />} tone="green" />
        <StatCard label="Bills" value={data.totalBills} icon={<ReceiptText className="size-5" />} tone="blue" />
        <StatCard label="Orders" value={data.totalOrders} icon={<BarChart3 className="size-5" />} tone="orange" />
        <StatCard label="Average bill" value={money(data.averageBill, c)} icon={<CalendarDays className="size-5" />} tone="violet" />
      </div>
      <Card>
        <CardHeader title="Daily sales" subtitle={`${longDate(data.from)} – ${longDate(data.to)}`} />
        <div className="p-5">
          <BarChart
            ariaLabel="Daily sales"
            valueFormatter={(v) => money(v, c)}
            data={data.days.map((d) => ({
              key: d.date,
              label: shortDate(d.date),
              value: d.total,
              tooltip: [longDate(d.date), `Sales ${money(d.total, c)}`, `${count(d.bills, "bill")} · ${count(d.orders, "order")}`],
            }))}
          />
        </div>
        <DataTable>
          <thead>
            <tr><th>Date</th><th className="text-right">Bills</th><th className="text-right">Orders</th><th className="text-right">Subtotal</th><th className="text-right">Discount</th><th className="text-right">Tax</th><th className="text-right">Total</th></tr>
          </thead>
          <tbody>
            {[...data.days].reverse().filter((d) => d.bills > 0 || d.orders > 0).map((d) => (
              <tr key={d.date}>
                <td>{longDate(d.date)}</td>
                <td className="text-right tabular-nums">{d.bills}</td>
                <td className="text-right tabular-nums">{d.orders}</td>
                <td className="text-right tabular-nums">{money(d.subtotal, c, { fixed: true })}</td>
                <td className="text-right tabular-nums">{money(d.discount, c, { fixed: true })}</td>
                <td className="text-right tabular-nums">{money(d.tax, c, { fixed: true })}</td>
                <td className="text-right font-semibold tabular-nums">{money(d.total, c, { fixed: true })}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {data.days.every((d) => d.bills === 0 && d.orders === 0) && <EmptyState title="No sales in this period" />}
      </Card>
    </div>
  );
}

function MonthlyReport({ c }: { c: string }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const { data, error, loading, reload } = useApi<MonthlySummary>(`/api/admin/reports/monthly?year=${year}`);
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="text-sm text-zinc-600">Year</span>
        <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-32">
          {Array.from({ length: 6 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
      </div>
      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {(loading || !data) && !error ? <LoadingBlock /> : data && (
        <Card>
          <CardHeader title={`Monthly sales — ${data.year}`} subtitle={`${money(data.totalSales, c)} from ${count(data.totalBills, "bill")} and ${count(data.totalOrders, "order")}`} />
          <div className="p-5">
            <BarChart
              ariaLabel={`Monthly sales for ${data.year}`}
              valueFormatter={(v) => money(v, c)}
              data={data.months.map((m) => ({
                key: String(m.month),
                label: m.name,
                value: m.total,
                tooltip: [`${m.name} ${data.year}`, `Sales ${money(m.total, c)}`, `${count(m.bills, "bill")} · ${count(m.orders, "order")}`],
              }))}
            />
          </div>
          <DataTable>
            <thead>
              <tr><th>Month</th><th className="text-right">Bills</th><th className="text-right">Orders</th><th className="text-right">Subtotal</th><th className="text-right">Discount</th><th className="text-right">Tax</th><th className="text-right">Total</th></tr>
            </thead>
            <tbody>
              {data.months.map((m) => (
                <tr key={m.month}>
                  <td>{m.name}</td>
                  <td className="text-right tabular-nums">{m.bills}</td>
                  <td className="text-right tabular-nums">{m.orders}</td>
                  <td className="text-right tabular-nums">{money(m.subtotal, c, { fixed: true })}</td>
                  <td className="text-right tabular-nums">{money(m.discount, c, { fixed: true })}</td>
                  <td className="text-right tabular-nums">{money(m.tax, c, { fixed: true })}</td>
                  <td className="text-right font-semibold tabular-nums">{money(m.total, c, { fixed: true })}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Card>
      )}
    </div>
  );
}

function TopItemsReport({ from, to, c }: { from: string; to: string; c: string }) {
  const { data, error, loading, reload } = useApi<TopItem[]>(`/api/admin/reports/top-items${qs({ from, to, limit: 15 })}`);
  if (error && !data) return <ErrorBanner message={error} onRetry={reload} />;
  if (loading || !data) return <LoadingBlock />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Most ordered items" subtitle="By quantity (cancelled orders excluded)" />
        <div className="p-5">
          {data.length === 0 ? <EmptyState title="No orders in this period" /> : (
            <RankBars rows={data.map((t) => ({ key: `${t.menuItemId}-${t.itemName}`, label: t.itemName, value: t.quantity, display: `${t.quantity} sold` }))} />
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title="Item revenue" />
        <DataTable minWidth={360}>
          <thead><tr><th>#</th><th>Item</th><th className="text-right">Qty</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>
            {data.map((t, i) => (
              <tr key={`${t.menuItemId}-${t.itemName}`}>
                <td className="text-zinc-400">{i + 1}</td>
                <td className="font-medium">{t.itemName}</td>
                <td className="text-right tabular-nums">{t.quantity}</td>
                <td className="text-right tabular-nums">{money(t.revenue, c, { fixed: true })}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Card>
    </div>
  );
}

function TablesReport({ from, to, c }: { from: string; to: string; c: string }) {
  const [tableId, setTableId] = useState("");
  const tables = useApi<RestaurantTable[]>("/api/admin/tables");
  const { data, error, loading, reload } = useApi<TableHistoryReport>(`/api/admin/reports/tables${qs({ from, to, tableId })}`);
  return (
    <div className="space-y-6">
      <Select value={tableId} onChange={(e) => setTableId(e.target.value)} className="w-auto min-w-40">
        <option value="">All tables</option>
        {tables.data?.map((t) => <option key={t.id} value={t.id}>{tableLabel(t.tableNumber)}</option>)}
      </Select>
      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {(loading || !data) && !error ? <LoadingBlock /> : data && (
        <>
          <Card>
            <CardHeader title="Billing by table" />
            {data.tables.length === 0 ? <EmptyState title="No finalized bills in this period" /> : (
              <DataTable>
                <thead><tr><th>Table</th><th className="text-right">Bills</th><th className="text-right">Total billed</th><th>Last bill</th></tr></thead>
                <tbody>
                  {data.tables.map((t) => (
                    <tr key={`${t.tableId}-${t.tableNumber}`}>
                      <td className="font-medium">{tableLabel(t.tableNumber)}{t.tableName ? <span className="ml-2 text-xs text-zinc-500">{t.tableName}</span> : null}</td>
                      <td className="text-right tabular-nums">{t.bills}</td>
                      <td className="text-right font-semibold tabular-nums">{money(t.total, c, { fixed: true })}</td>
                      <td className="text-zinc-500">{dateTime(t.lastBillAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </Card>
          {data.bills.length > 0 && (
            <Card>
              <CardHeader title="Bills" subtitle="Most recent first" />
              <DataTable>
                <thead><tr><th>Bill</th><th>Table</th><th>Finalized</th><th className="text-right">Orders</th><th className="text-right">Total</th><th>Status</th></tr></thead>
                <tbody>
                  {data.bills.map((b) => (
                    <tr key={b.id}>
                      <td className="font-mono">{b.billNumber}</td>
                      <td>{tableLabel(b.tableNumber)}</td>
                      <td className="text-zinc-500">{dateTime(b.finalizedAt)}</td>
                      <td className="text-right tabular-nums">{b.orderCount}</td>
                      <td className="text-right font-semibold tabular-nums">{money(b.grandTotal, c, { fixed: true })}</td>
                      <td>{b.paymentStatus === "Paid" ? <Badge tone="green">Paid</Badge> : <Badge tone="red">Unpaid</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
