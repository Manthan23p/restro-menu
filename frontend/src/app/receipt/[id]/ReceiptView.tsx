"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { dateTime, money, paymentMethodLabel } from "@/lib/format";
import type { Receipt } from "@/lib/types";

/**
 * Thermal-printer-friendly receipt (80 mm roll; also prints fine on A4).
 * /receipt/{billId}?autoprint=1 opens the print dialog as soon as the receipt has rendered.
 */
export function ReceiptView() {
  const params = useParams<{ id: string }>();
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flags] = useState(() => {
    if (typeof window === "undefined") return { autoprint: false, embedded: false };
    const q = new URLSearchParams(window.location.search);
    return { autoprint: q.get("autoprint") === "1", embedded: q.get("embedded") === "1" };
  });
  const printed = useRef(false);

  useEffect(() => {
    let active = true;
    api
      .get<Receipt>(`/api/admin/bills/${encodeURIComponent(params.id)}/receipt`)
      .then((r) => active && setReceipt(r))
      .catch((e) => active && setError(errorMessage(e)));
    return () => {
      active = false;
    };
  }, [params.id]);

  useEffect(() => {
    if (!receipt || !flags.autoprint || printed.current) return;
    printed.current = true;
    const ready = document.fonts?.ready ?? Promise.resolve();
    void ready.then(() =>
      setTimeout(() => {
        window.focus();
        window.print();
      }, 150),
    );
  }, [receipt, flags.autoprint]);

  if (error) return <p style={{ padding: 16, fontFamily: "system-ui" }}>Could not load the receipt: {error}</p>;
  if (!receipt) return <p style={{ padding: 16, fontFamily: "system-ui" }}>Loading receipt…</p>;

  const { restaurant: r, bill } = receipt;
  const c = r.currencySymbol;
  const m = (v: number) => money(v, c, { fixed: true });
  const placedOrders = bill.orders.filter((o) => o.status === "Placed");

  return (
    <div className="receipt-screen">
      <style>{RECEIPT_CSS}</style>
      {!flags.embedded && (
        <div className="receipt-toolbar">
          <button type="button" onClick={() => window.print()}>Print</button>
          <button type="button" onClick={() => window.close()}>Close</button>
        </div>
      )}
      <article className="receipt">
        <header className="center">
          <div className="r-name">{r.name}</div>
          {r.address && <div>{r.address}</div>}
          {r.phone && <div>Tel: {r.phone}</div>}
          {r.email && <div>{r.email}</div>}
          {receipt.taxRegistrationNumber && <div>{r.taxLabel}IN: {receipt.taxRegistrationNumber}</div>}
        </header>

        <div className="rule" />
        <div className="center r-title">{bill.status === "Open" ? "PROVISIONAL BILL" : "TAX INVOICE"}</div>
        <div className="row"><span>Bill No</span><span>{bill.billNumber ?? "—"}</span></div>
        <div className="row"><span>Table</span><span>{String(bill.tableNumber).padStart(2, "0")}{bill.tableName ? ` (${bill.tableName})` : ""}</span></div>
        <div className="row"><span>Date</span><span>{dateTime(bill.finalizedAt ?? new Date().toISOString())}</span></div>
        <div className="row"><span>Orders</span><span>{placedOrders.length}</span></div>
        <div className="rule" />

        <table>
          <thead>
            <tr>
              <th className="l">Item</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Amt</th>
            </tr>
          </thead>
          <tbody>
            {bill.lines.map((l) => (
              <tr key={`${l.menuItemId}-${l.itemName}-${l.unitPrice}`}>
                <td className="l">{l.itemName}</td>
                <td>{l.quantity}</td>
                <td>{l.unitPrice.toFixed(2)}</td>
                <td>{l.lineTotal.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="rule" />

        <div className="row"><span>Subtotal</span><span>{m(bill.subtotal)}</span></div>
        {bill.discountAmount > 0 && (
          <div className="row"><span>Discount{bill.discountPercent ? ` (${bill.discountPercent}%)` : ""}</span><span>-{m(bill.discountAmount)}</span></div>
        )}
        {bill.taxPercent > 0 && (
          <div className="row"><span>{bill.taxLabel} ({bill.taxPercent}%)</span><span>{m(bill.taxAmount)}</span></div>
        )}
        <div className="rule thick" />
        <div className="row r-total"><span>GRAND TOTAL</span><span>{m(bill.grandTotal)}</span></div>
        <div className="rule thick" />
        <div className="row">
          <span>Payment</span>
          <span>{bill.paymentStatus === "Paid" ? `PAID${bill.paymentMethod ? ` (${paymentMethodLabel[bill.paymentMethod]})` : ""}` : "UNPAID"}</span>
        </div>
        <div className="small">Order refs: {placedOrders.map((o) => o.orderReference).join(", ")}</div>

        <div className="rule" />
        <footer className="center">
          {receipt.receiptFooter && <div>{receipt.receiptFooter}</div>}
          <div className="small">All prices in {c}.</div>
        </footer>
      </article>
    </div>
  );
}

const RECEIPT_CSS = `
  @page { margin: 3mm; }
  html, body { background: #f4f4f5; margin: 0; }
  .receipt-screen { padding: 24px 0; }
  .receipt-toolbar { display: flex; gap: 8px; justify-content: center; margin-bottom: 16px; font-family: system-ui, sans-serif; }
  .receipt-toolbar button { padding: 8px 16px; border-radius: 8px; border: 1px solid #d4d4d8; background: #fff; cursor: pointer; font-size: 14px; }
  .receipt { width: 72mm; margin: 0 auto; background: #fff; color: #000; padding: 4mm; box-shadow: 0 4px 24px rgb(0 0 0 / .12);
             font-family: "Courier New", ui-monospace, monospace; font-size: 12px; line-height: 1.35; }
  .center { text-align: center; }
  .r-name { font-size: 17px; font-weight: 700; margin-bottom: 2px; text-transform: uppercase; }
  .r-title { font-weight: 700; letter-spacing: 2px; margin: 2px 0 4px; }
  .r-total { font-size: 15px; font-weight: 700; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .row span:last-child { text-align: right; }
  .rule { border-top: 1px dashed #000; margin: 6px 0; }
  .rule.thick { border-top: 2px solid #000; }
  .small { font-size: 10px; margin-top: 4px; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 1px 0; text-align: right; vertical-align: top; }
  th { border-bottom: 1px dashed #000; font-weight: 700; }
  .l { text-align: left; padding-right: 4px; }
  td:nth-child(2) { width: 9mm; } td:nth-child(3), td:nth-child(4) { width: 15mm; }
  @media print {
    html, body { background: #fff; }
    .receipt-screen { padding: 0; }
    .receipt-toolbar { display: none; }
    .receipt { box-shadow: none; margin: 0; width: 72mm; padding: 0; }
  }
`;
