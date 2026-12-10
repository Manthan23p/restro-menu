"use client";

import { ClipboardList, IndianRupee, ReceiptText, Table2, TrendingUp, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { BarChart, RankBars } from "@/components/admin/BarChart";
import { Badge, Card, CardHeader, DataTable, EmptyState, ErrorBanner, LoadingBlock, PageHeader, StatCard } from "@/components/admin/ui";
import { count, money, shortDate, tableLabel, timeOrDate } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Dashboard } from "@/lib/types";

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi<Dashboard>("/api/admin/dashboard", { pollMs: 8_000 });
  const c = data?.currencySymbol ?? "₹";

  return (
    <>
      <PageHeader title="Dashboard" description="Today at a glance. Figures refresh automatically." />
      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Today's sales" value={money(data.todaySales, c)} hint={`${count(data.todayBills, "finalized bill")}`} icon={<IndianRupee className="size-5" />} tone="green" />
            <StatCard label="Today's orders" value={data.todayOrders} hint={`${money(data.todayOrderValue, c)} ordered`} icon={<ClipboardList className="size-5" />} tone="blue" />
            <StatCard label="Active tables" value={data.activeTables} hint={`${money(data.openBillsAmount, c)} running (est.)`} icon={<Table2 className="size-5" />} tone="amber" />
            <StatCard label="Pending / unpaid bills" value={data.pendingBills} hint={data.pendingBills ? `${money(data.pendingAmount, c)} to collect` : "All settled"} icon={<ReceiptText className="size-5" />} tone={data.pendingBills ? "red" : "zinc"} />
            <StatCard label="Menu items" value={data.totalMenuItems} hint={`${data.availableMenuItems} available · ${data.totalCategories} categories`} icon={<UtensilsCrossed className="size-5" />} tone="orange" />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader title="Sales — last 7 days" subtitle="Grand total of finalized bills per day" />
              <div className="p-5">
                <BarChart
                  ariaLabel="Sales for the last 7 days"
                  valueFormatter={(v) => money(v, c)}
                  data={data.last7Days.map((d) => ({
                    key: d.date,
                    label: shortDate(d.date),
                    value: d.sales,
                    tooltip: [shortDate(d.date), `Sales ${money(d.sales, c)}`, `${count(d.bills, "bill")} · ${count(d.orders, "order")}`],
                  }))}
                />
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-zinc-500">Show as table</summary>
                  <DataTable className="mt-2">
                    <thead>
                      <tr><th>Day</th><th className="text-right">Bills</th><th className="text-right">Orders</th><th className="text-right">Sales</th></tr>
                    </thead>
                    <tbody>
                      {data.last7Days.map((d) => (
                        <tr key={d.date}>
                          <td>{shortDate(d.date)}</td>
                          <td className="text-right tabular-nums">{d.bills}</td>
                          <td className="text-right tabular-nums">{d.orders}</td>
                          <td className="text-right tabular-nums">{money(d.sales, c)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                </details>
              </div>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader title="Most popular items" subtitle="By quantity ordered, last 30 days" actions={<Link href="/admin/reports" className="text-sm font-medium text-orange-600 hover:underline">Reports</Link>} />
              <div className="p-5">
                {data.topItems.length === 0 ? (
                  <EmptyState icon={<TrendingUp className="size-10" />} title="No orders yet" description="Popular dishes will show up here." />
                ) : (
                  <RankBars
                    rows={data.topItems.map((t) => ({
                      key: `${t.menuItemId}-${t.itemName}`,
                      label: t.itemName,
                      value: t.quantity,
                      display: `${t.quantity} sold`,
                      sub: money(t.revenue, c),
                    }))}
                  />
                )}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Recent orders" actions={<Link href="/admin/orders" className="text-sm font-medium text-orange-600 hover:underline">All orders</Link>} />
            {data.recentOrders.length === 0 ? (
              <EmptyState icon={<ClipboardList className="size-10" />} title="No orders yet" description="Orders placed from the customer menu appear here in real time." />
            ) : (
              <DataTable>
                <thead>
                  <tr><th>Order</th><th>Table</th><th>Time</th><th className="text-right">Qty</th><th className="text-right">Amount</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {data.recentOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="font-mono font-medium">{o.orderReference}</td>
                      <td>{tableLabel(o.tableNumber)}</td>
                      <td className="text-zinc-500">{timeOrDate(o.placedAt)}</td>
                      <td className="text-right tabular-nums">{o.totalQuantity}</td>
                      <td className="text-right tabular-nums">{money(o.subtotal, c)}</td>
                      <td>{o.status === "Placed" ? <Badge tone="green">Placed</Badge> : <Badge tone="red">Cancelled</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
