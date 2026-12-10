"use client";

import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChefHat,
  Clock,
  ExternalLink,
  Lock,
  Printer,
  ReceiptIndianRupee,
  RefreshCcw,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Segmented,
  useToast,
} from "@/components/admin/ui";
import { ApiError, api, errorMessage } from "@/lib/api";
import { count, dateTime, money, paymentMethodLabel, percentOf, sumMoney, tableLabel, timeAgo, timeOrDate } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { openReceipt, printReceipt } from "@/lib/print";
import { KITCHEN_STATUS, billStatusMeta } from "@/lib/status";
import type { ActiveBill, Bill, DiscountType, Order, PaymentMethod, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

function initialBillId(): number | null {
  if (typeof window === "undefined") return null;
  const id = Number(new URLSearchParams(window.location.search).get("bill"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * The cashier's workspace. "Open" lists the tables still ordering; "All" lists every bill of today, paid ones included,
 * so the day can be checked at closing time. A bill can be printed (finalized, still unpaid) or marked as paid, which
 * finalizes and closes it in one step so the table is free. Both wait until the kitchen has marked every order ready.
 * Used by the admin's Billing page and by the cashier screen.
 */
export function BillingWorkspace({ showHeader = true }: { showHeader?: boolean }) {
  const active = useApi<ActiveBill[]>("/api/admin/bills/today", { pollMs: 4_000 });
  const settings = useApi<Settings>("/api/admin/settings");
  const currency = settings.data?.currencySymbol ?? "₹";
  const [selectedId, setSelectedId] = useState<number | null>(initialBillId);
  const [filter, setFilter] = useState<"open" | "all">("open");

  const bills = useMemo(() => (active.data ?? []).filter((b) => filter === "all" || b.status === "Open"), [active.data, filter]);
  const paid = useMemo(() => (active.data ?? []).filter((b) => b.paymentStatus === "Paid"), [active.data]);

  return (
    <>
      {showHeader && (
        <PageHeader
          title="Billing"
          description="Open shows the tables still ordering; All shows every bill of today. Orders from the same table are combined into one bill."
        />
      )}
      {active.error && !active.data && <ErrorBanner message={active.error} onRetry={active.reload} />}
      {active.loading && <LoadingBlock />}

      {active.data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
          {/* Active bills list */}
          <div className={cn("space-y-3", selectedId !== null && "hidden lg:block")}>
            <Segmented
              value={filter}
              onChange={setFilter}
              options={[
                { value: "open", label: `Open (${active.data.filter((b) => b.status === "Open").length})` },
                { value: "all", label: `All today (${active.data.length})` },
              ]}
            />
            {filter === "all" && paid.length > 0 && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                Collected today: <strong className="tabular-nums">{money(sumMoney(...paid.map((b) => b.grandTotal)), currency, { fixed: true })}</strong>{" "}
                from {count(paid.length, "paid bill")}
              </p>
            )}
            {bills.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<ReceiptIndianRupee className="size-10" />}
                  title={filter === "open" ? "No open bills" : "No bills today"}
                  description={filter === "open" ? "When a customer places an order, the table's bill appears here." : "Today's bills appear here, and stay until the day ends."}
                />
              </Card>
            ) : (
              bills.map((b) => {
                const meta = billStatusMeta(b.status, b.paymentStatus);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedId(b.id)}
                    className={cn(
                      "w-full rounded-xl border bg-white p-4 text-left shadow-sm transition hover:border-orange-300",
                      selectedId === b.id ? "border-orange-500 ring-2 ring-orange-500/20" : "border-zinc-200",
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xl font-bold tracking-tight">{tableLabel(b.tableNumber)}</div>
                        {b.tableName && <div className="text-xs text-zinc-500">{b.tableName}</div>}
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-semibold tabular-nums">{money(b.grandTotal, currency)}</div>
                        <div className="text-[11px] text-zinc-500">{b.isEstimate ? "est. incl. tax" : b.billNumber}</div>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      {b.preparingCount > 0 && (
                        <Badge tone="amber"><ChefHat className="size-3" /> {b.preparingCount} in kitchen</Badge>
                      )}
                      <span>{count(b.orderCount, "order")} · {count(b.itemCount, "item")}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="size-3" />{timeAgo((b.status === "Open" ? null : b.finalizedAt) ?? b.lastOrderAt ?? b.openedAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected bill */}
          <div className={cn(selectedId === null && "hidden lg:block")}>
            {selectedId === null ? (
              <Card className="h-full">
                <EmptyState icon={<ReceiptIndianRupee className="size-10" />} title="Select a table" description="Choose a bill on the left to review its orders, print it or mark it as paid." />
              </Card>
            ) : (
              <BillPanel
                key={selectedId}
                billId={selectedId}
                currency={currency}
                onBack={() => setSelectedId(null)}
                onChanged={() => void active.reload()}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

function BillPanel({ billId, currency, onBack, onChanged }: { billId: number; currency: string; onBack: () => void; onChanged: () => void }) {
  const { data: bill, error, loading, reload, setData } = useApi<Bill>(`/api/admin/bills/${billId}`, { pollMs: 4_000 });
  const toast = useToast();
  const [tab, setTab] = useState<"combined" | "orders">("combined");
  const [dialog, setDialog] = useState<null | "print" | "paid" | "pay" | "close" | "void">(null);
  const [cancelling, setCancelling] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  const m = (v: number) => money(v, currency, { fixed: true });

  async function act(fn: () => Promise<Bill>, success: string, after?: (b: Bill) => void) {
    setBusy(true);
    try {
      const updated = await fn();
      setData(updated);
      toast.success(success);
      setDialog(null);
      after?.(updated);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
      if (e instanceof ApiError && e.status === 409) {
        setDialog(null);
        await reload();
        onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!cancelling) return;
    setBusy(true);
    try {
      await api.post(`/api/admin/orders/${cancelling.id}/cancel`);
      toast.success(`Order ${cancelling.orderReference} cancelled`);
      setCancelling(null);
      await reload();
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (error && !bill) return <ErrorBanner message={error} onRetry={reload} />;
  if (loading || !bill) return <Card><LoadingBlock /></Card>;

  const meta = billStatusMeta(bill.status, bill.paymentStatus);
  const placed = bill.orders.filter((o) => o.status === "Placed");
  // The bill can be printed only once the kitchen has ticked every order ready (the API enforces this too).
  const preparing = placed.filter((o) => o.kitchenStatus === "New" || o.kitchenStatus === "Preparing").length;
  const isOpen = bill.status === "Open";
  const isFinalized = bill.status === "Finalized";

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 p-5">
        <div className="flex items-start gap-3">
          <button type="button" onClick={onBack} className="mt-1 inline-flex size-8 items-center justify-center rounded-lg hover:bg-zinc-100 lg:hidden" aria-label="Back to bills">
            <ArrowLeft className="size-5" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold tracking-tight">{tableLabel(bill.tableNumber)}</h2>
              <Badge tone={meta.tone}>{meta.label}</Badge>
              {!isOpen && <Badge tone="zinc"><Lock className="size-3" /> Locked</Badge>}
            </div>
            <p className="mt-1 text-sm text-zinc-500">
              {bill.billNumber ? <span className="font-mono font-medium text-zinc-700">{bill.billNumber}</span> : "Bill not finalized yet"}
              {" · "}opened {dateTime(bill.openedAt)}
              {bill.finalizedAt && <> · finalized {dateTime(bill.finalizedAt)}</>}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" icon={<RefreshCcw className="size-4" />} onClick={() => void reload()}>Refresh</Button>
      </div>

      <div className="border-b border-zinc-100 px-5 pt-3">
        <div className="flex gap-6 text-sm">
          {(["combined", "orders"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn("-mb-px border-b-2 pb-2.5 font-medium transition", tab === t ? "border-orange-600 text-orange-700" : "border-transparent text-zinc-500 hover:text-zinc-800")}
            >
              {t === "combined" ? "Combined items" : `Order history (${bill.orders.length})`}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5">
        {tab === "combined" ? (
          bill.lines.length === 0 ? (
            <p className="py-8 text-center text-sm text-zinc-500">No items on this bill.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-200 text-left text-xs uppercase tracking-wide text-zinc-500">
                    <th className="py-2 pr-3 font-medium">Item</th>
                    <th className="px-3 py-2 text-right font-medium">Qty</th>
                    <th className="px-3 py-2 text-right font-medium">Unit price</th>
                    <th className="py-2 pl-3 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {bill.lines.map((l) => (
                    <tr key={`${l.menuItemId}-${l.itemName}-${l.unitPrice}`}>
                      <td className="py-2.5 pr-3">
                        <span className="font-medium">{l.itemName}</span>
                        {l.orderCount > 1 && <span className="ml-2 text-xs text-zinc-500">from {l.orderCount} orders</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{l.quantity}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-zinc-600">{m(l.unitPrice)}</td>
                      <td className="py-2.5 pl-3 text-right font-medium tabular-nums">{m(l.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <ol className="space-y-3">
            {bill.orders.map((o, idx) => (
              <li key={o.id} className={cn("rounded-lg border p-4", o.status === "Cancelled" ? "border-dashed border-zinc-200 bg-zinc-50 opacity-70" : "border-zinc-200")}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-zinc-400">#{idx + 1}</span>
                    <span className="font-mono font-semibold">{o.orderReference}</span>
                    <span className="text-sm text-zinc-500">{timeOrDate(o.placedAt)}</span>
                    {o.status === "Cancelled" ? (
                      <Badge tone="red">Cancelled</Badge>
                    ) : (
                      <Badge tone={KITCHEN_STATUS[o.kitchenStatus].tone}>{KITCHEN_STATUS[o.kitchenStatus].label}</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">{m(o.subtotal)}</span>
                    {isOpen && o.status === "Placed" && (
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setCancelling(o)}>Cancel</Button>
                    )}
                  </div>
                </div>
                <ul className="mt-2 space-y-0.5 text-sm text-zinc-600">
                  {o.items.map((i) => (
                    <li key={`${i.menuItemId}-${i.itemName}`} className="flex justify-between gap-3">
                      <span>{i.quantity} × {i.itemName}</span>
                      <span className="tabular-nums">{m(i.lineTotal)}</span>
                    </li>
                  ))}
                </ul>
                {o.note && <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">Note: {o.note}</p>}
              </li>
            ))}
          </ol>
        )}

        {/* Totals */}
        <dl className="mt-5 space-y-1.5 rounded-xl bg-zinc-50 p-4 text-sm">
          <div className="flex justify-between"><dt className="text-zinc-500">Subtotal ({count(placed.length, "order")})</dt><dd className="tabular-nums">{m(bill.subtotal)}</dd></div>
          {bill.discountAmount > 0 && (
            <div className="flex justify-between"><dt className="text-zinc-500">Discount{bill.discountPercent ? ` (${bill.discountPercent}%)` : ""}</dt><dd className="tabular-nums">-{m(bill.discountAmount)}</dd></div>
          )}
          {bill.taxPercent > 0 && (
            <div className="flex justify-between"><dt className="text-zinc-500">{bill.taxLabel} ({bill.taxPercent}%)</dt><dd className="tabular-nums">{m(bill.taxAmount)}</dd></div>
          )}
          <div className="flex justify-between border-t border-zinc-200 pt-2 text-lg font-bold"><dt>Grand total</dt><dd className="tabular-nums">{m(bill.grandTotal)}</dd></div>
          {bill.isEstimate && <p className="text-xs text-zinc-500">Estimate — discount and final tax are applied when you finalize.</p>}
          {bill.paymentStatus === "Paid" && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700"><CheckCircle2 className="size-4" /> Paid by {bill.paymentMethod ? paymentMethodLabel[bill.paymentMethod] : "—"} · {dateTime(bill.paidAt)}</p>
          )}
        </dl>

        {/* Actions */}
        <div className="mt-5 flex flex-wrap gap-2">
          {isOpen && placed.length > 0 && preparing > 0 && (
            <Button size="lg" icon={<ChefHat className="size-5" />} disabled title="Waiting for the kitchen to mark every order ready" className="flex-1 sm:flex-none">
              Waiting for kitchen
            </Button>
          )}
          {isOpen && placed.length > 0 && preparing === 0 && (
            <>
              <Button size="lg" variant="secondary" icon={<Printer className="size-5" />} onClick={() => setDialog("print")} className="flex-1 sm:flex-none">
                Print bill
              </Button>
              <Button size="lg" variant="success" icon={<Wallet className="size-5" />} onClick={() => setDialog("paid")} className="flex-1 sm:flex-none">
                Mark as paid
              </Button>
            </>
          )}
          {isOpen && placed.length === 0 && (
            <Button variant="secondary" icon={<Ban className="size-4" />} onClick={() => setDialog("void")}>Void empty bill</Button>
          )}
          {!isOpen && (
            <>
              <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => printReceipt(bill.id)}>Reprint</Button>
              <Button variant="ghost" icon={<ExternalLink className="size-4" />} onClick={() => openReceipt(bill.id)}>View receipt</Button>
            </>
          )}
          {isFinalized && bill.paymentStatus === "Unpaid" && (
            <Button variant="success" icon={<Wallet className="size-4" />} onClick={() => setDialog("pay")}>Mark as paid</Button>
          )}
          {isFinalized && bill.paymentStatus === "Paid" && (
            <Button variant="primary" icon={<RefreshCcw className="size-4" />} onClick={() => setDialog("close")}>Open new session</Button>
          )}
        </div>
        {isOpen && preparing > 0 && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <ChefHat className="mt-0.5 size-4 shrink-0" />
            <span>
              {preparing === 1 ? "1 order is" : `${preparing} orders are`} still being prepared. You can print the bill or mark it as paid once the kitchen marks
              {preparing === 1 ? " it" : " them"} ready; this updates by itself.
            </span>
          </p>
        )}
        {isFinalized && (
          <p className="mt-3 text-xs text-zinc-500">
            This bill is locked. Customers at {tableLabel(bill.tableNumber)} are asked to contact staff until you mark it as paid, which frees the table.
          </p>
        )}
        {(bill.status === "Closed" || bill.status === "Voided") && (
          <p className="mt-3 text-sm text-zinc-500">
            {bill.status === "Closed" ? "Paid and closed" : "Bill voided"} {dateTime(bill.closedAt)} — {tableLabel(bill.tableNumber)} is available for new orders.
          </p>
        )}
      </div>

      {(dialog === "print" || dialog === "paid") && (
        <FinalizeDialog
          mode={dialog}
          bill={bill}
          currency={currency}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={(body) =>
            dialog === "print"
              ? void act(
                  () => api.post<Bill>(`/api/admin/bills/${bill.id}/finalize`, { ...body, expectedVersion: bill.version }),
                  "Bill saved — opening print dialog",
                  (b) => printReceipt(b.id),
                )
              : void act(
                  () => api.post<Bill>(`/api/admin/bills/${bill.id}/finalize`, { ...body, closeSession: true, expectedVersion: bill.version }),
                  `Paid — ${tableLabel(bill.tableNumber)} is available again`,
                )
          }
        />
      )}

      {/* A printed bill: paying it also closes it, so the table is free. */}
      {dialog === "pay" && (
        <PaymentDialog
          title="Mark as paid"
          description={`Grand total ${m(bill.grandTotal)} for ${tableLabel(bill.tableNumber)}. This closes the bill and makes the table available.`}
          confirmLabel="Mark as paid"
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={(method) => void act(() => api.post<Bill>(`/api/admin/bills/${bill.id}/close`, { paymentMethod: method }), `Paid — ${tableLabel(bill.tableNumber)} is available again`)}
        />
      )}

      <ConfirmDialog
        open={dialog === "close"}
        tone="primary"
        title="Open new session?"
        confirmLabel="Open new session"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void act(() => api.post<Bill>(`/api/admin/bills/${bill.id}/close`, {}), `${tableLabel(bill.tableNumber)} is available again`)}
        message={<p>Closes bill <strong>{bill.billNumber}</strong>. {tableLabel(bill.tableNumber)} becomes available and the next order starts a new bill.</p>}
      />

      <ConfirmDialog
        open={dialog === "void"}
        title="Void this bill?"
        confirmLabel="Void bill"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() => void act(() => api.post<Bill>(`/api/admin/bills/${bill.id}/void`), "Bill voided")}
        message={<p>All orders on this bill were cancelled. Voiding it frees {tableLabel(bill.tableNumber)}.</p>}
      />

      <ConfirmDialog
        open={!!cancelling}
        title="Cancel order?"
        confirmLabel="Cancel order"
        loading={busy}
        onCancel={() => setCancelling(null)}
        onConfirm={() => void cancelOrder()}
        message={<p>Order <strong>{cancelling?.orderReference}</strong> ({cancelling && m(cancelling.subtotal)}) will be removed from this bill. Its history is kept.</p>}
      />
    </Card>
  );
}

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: "Cash", label: "Cash" },
  { value: "Upi", label: "UPI" },
  { value: "Card", label: "Card" },
  { value: "Other", label: "Other" },
];

/** Print: saves and locks the bill, still unpaid. Paid: saves it, records the payment and closes it. */
function FinalizeDialog({
  mode,
  bill,
  currency,
  busy,
  onCancel,
  onConfirm,
}: {
  mode: "print" | "paid";
  bill: Bill;
  currency: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (body: { discountType: DiscountType; discountValue: number; paymentMethod: PaymentMethod | null }) => void;
}) {
  const paying = mode === "paid";
  const [discountType, setDiscountType] = useState<DiscountType>("None");
  const [discountValue, setDiscountValue] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("Cash");

  const value = Number(discountValue) || 0;
  const discount =
    discountType === "Percent" ? percentOf(bill.subtotal, Math.min(value, 100)) : discountType === "Amount" ? Math.min(value, bill.subtotal) : 0;
  const taxable = sumMoney(bill.subtotal, -discount);
  const tax = percentOf(taxable, bill.taxPercent);
  const grand = sumMoney(taxable, tax);
  const invalid =
    discountType !== "None" && (value < 0 || (discountType === "Percent" && value > 100) || (discountType === "Amount" && value > bill.subtotal));
  const m = (v: number) => money(v, currency, { fixed: true });

  return (
    <Modal
      open
      onClose={onCancel}
      title={`${paying ? "Mark as paid" : "Print bill"} — ${tableLabel(bill.tableNumber)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button
            variant={paying ? "success" : "primary"}
            icon={paying ? <Wallet className="size-4" /> : <Printer className="size-4" />}
            loading={busy}
            disabled={invalid}
            onClick={() => onConfirm({ discountType, discountValue: discountType === "None" ? 0 : value, paymentMethod: paying ? payment : null })}
          >
            {paying ? `Confirm — paid ${m(grand)}` : "Save & print"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          <Lock className="mt-0.5 size-4 shrink-0" />
          <p>
            {paying
              ? "This saves the bill as paid and closes it. The table becomes available for the next guests."
              : "This saves and locks the bill, then prints it. The table cannot place more orders until the bill is marked as paid."}
          </p>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-zinc-700">Discount</span>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              value={discountType}
              onChange={setDiscountType}
              options={[
                { value: "None", label: "None" },
                { value: "Percent", label: "Percent %" },
                { value: "Amount", label: `Amount ${currency}` },
              ]}
            />
            {discountType !== "None" && (
              <Input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-32"
                placeholder={discountType === "Percent" ? "e.g. 10" : "e.g. 50"}
                autoFocus
              />
            )}
          </div>
          {invalid && <p className="mt-1 text-xs text-red-600">{discountType === "Percent" ? "Percentage must be between 0 and 100." : "Discount cannot exceed the subtotal."}</p>}
        </div>

        {paying && (
          <div>
            <span className="mb-1.5 block text-sm font-medium text-zinc-700">Paid by</span>
            <Segmented value={payment} onChange={setPayment} options={PAYMENT_OPTIONS} />
          </div>
        )}

        <dl className="space-y-1.5 rounded-xl border border-zinc-200 p-4 text-sm">
          <div className="flex justify-between"><dt className="text-zinc-500">Subtotal</dt><dd className="tabular-nums">{m(bill.subtotal)}</dd></div>
          {discount > 0 && <div className="flex justify-between"><dt className="text-zinc-500">Discount</dt><dd className="tabular-nums">-{m(discount)}</dd></div>}
          {bill.taxPercent > 0 && <div className="flex justify-between"><dt className="text-zinc-500">{bill.taxLabel} ({bill.taxPercent}%)</dt><dd className="tabular-nums">{m(tax)}</dd></div>}
          <div className="flex justify-between border-t border-zinc-200 pt-2 text-lg font-bold"><dt>Grand total</dt><dd className="tabular-nums">{m(grand)}</dd></div>
        </dl>
      </div>
    </Modal>
  );
}

function PaymentDialog({
  title,
  description,
  confirmLabel,
  busy,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (method: PaymentMethod) => void;
}) {
  const [method, setMethod] = useState<PaymentMethod>("Cash");
  return (
    <Modal
      open
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant="success" loading={busy} onClick={() => onConfirm(method)}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm text-zinc-600">{description}</p>
      <div className="mt-4">
        <span className="mb-1.5 block text-sm font-medium text-zinc-700">Payment method</span>
        <Segmented value={method} onChange={setMethod} options={PAYMENT_OPTIONS} />
      </div>
    </Modal>
  );
}
