"use client";

import { Copy, ExternalLink, LayoutGrid, Map as MapIcon, Pencil, Plus, Power, Printer, QrCode, ReceiptIndianRupee, RefreshCw, Rows3, Table2, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { FloorPlan } from "@/components/admin/FloorPlan";
import { LinkAddressNote, TableQrCard } from "@/components/admin/QrBits";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  useToast,
} from "@/components/admin/ui";
import { api, errorMessage } from "@/lib/api";
import { count, money, tableLabel, timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { useLinks } from "@/lib/links";
import { TABLE_STATUS as STATUS_META } from "@/lib/status";
import type { RestaurantTable, Settings, TableStatus } from "@/lib/types";
import { cn, storage } from "@/lib/utils";


interface FormState {
  id?: number;
  tableNumber: string;
  name: string;
  seats: string;
  isActive: boolean;
}

export default function TablesPage() {
  const { data, error, loading, reload } = useApi<RestaurantTable[]>("/api/admin/tables", { pollMs: 5_000 });
  const settings = useApi<Settings>("/api/admin/settings");
  const currency = settings.data?.currencySymbol ?? "₹";
  const toast = useToast();
  const links = useLinks();

  const [view, setView] = useState<"grid" | "floor">(() => (storage.get<string>("rm_tables_view", "grid") === "floor" ? "floor" : "grid"));
  const [selected, setSelected] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [bulk, setBulk] = useState<{ from: string; to: string; seats: string } | null>(null);
  const [qr, setQr] = useState<RestaurantTable | null>(null);
  const [deleting, setDeleting] = useState<RestaurantTable | null>(null);
  const [renewing, setRenewing] = useState<RestaurantTable | null>(null);
  const [busy, setBusy] = useState(false);

  const counts = (data ?? []).reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.status]: (acc[t.status] ?? 0) + 1 }), {});

  async function save() {
    if (!form) return;
    setSaving(true);
    setFormError(null);
    const body = {
      tableNumber: Number(form.tableNumber),
      name: form.name || null,
      seats: form.seats ? Number(form.seats) : null,
      isActive: form.isActive,
    };
    try {
      if (form.id) await api.put(`/api/admin/tables/${form.id}`, body);
      else await api.post("/api/admin/tables", body);
      toast.success(form.id ? "Table updated" : `${tableLabel(body.tableNumber)} added`);
      setForm(null);
      setSelected(null);
      await reload();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function saveBulk() {
    if (!bulk) return;
    setSaving(true);
    setFormError(null);
    try {
      await api.post("/api/admin/tables/bulk", { from: Number(bulk.from), to: Number(bulk.to), seats: bulk.seats ? Number(bulk.seats) : null });
      toast.success("Tables created");
      setBulk(null);
      await reload();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(t: RestaurantTable) {
    try {
      await api.patch(`/api/admin/tables/${t.id}/active`, { value: !t.isActive });
      toast.success(t.isActive ? `${tableLabel(t.tableNumber)} deactivated` : `${tableLabel(t.tableNumber)} activated`);
      setSelected(null);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/api/admin/tables/${deleting.id}`);
      toast.success(`${tableLabel(deleting.tableNumber)} deleted`);
      setDeleting(null);
      setSelected(null);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  /** A new QR code for the table: the printed one stops working at once (e.g. a code was photographed or lost). */
  async function confirmRenew() {
    if (!renewing) return;
    setBusy(true);
    try {
      const updated = await api.post<RestaurantTable>(`/api/admin/tables/${renewing.id}/regenerate-token`);
      toast.success(`New QR code for ${tableLabel(updated.tableNumber)}. Print it and replace the old one.`);
      setRenewing(null);
      setSelected(null);
      setQr(updated);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed. Select the link and copy it manually.");
    }
  }

  const nextNumber = (data ?? []).reduce((m, t) => Math.max(m, t.tableNumber), 0) + 1;

  return (
    <>
      <PageHeader
        title="Tables & QR codes"
        description="Each table has its own QR code. Guests scan it to open the menu for that table only. Status updates automatically."
        actions={
          <>
            <Link href="/admin/tables/qr-codes" className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium shadow-sm hover:bg-zinc-50">
              <Printer className="size-4" /> Print all QR codes
            </Link>
            <Button variant="secondary" icon={<Rows3 className="size-4" />} onClick={() => { setFormError(null); setBulk({ from: String(nextNumber), to: String(nextNumber + 4), seats: "4" }); }}>
              Add range
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => { setFormError(null); setForm({ tableNumber: String(nextNumber), name: "", seats: "4", isActive: true }); }}>
              Add table
            </Button>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap gap-2">
        {(Object.keys(STATUS_META) as TableStatus[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm">
            <span className={cn("size-2.5 rounded-full", STATUS_META[s].dot)} />
            {STATUS_META[s].label}
            <span className="font-semibold tabular-nums">{counts[s] ?? 0}</span>
          </span>
        ))}
      </div>

      <div className="mb-4 inline-flex rounded-lg border border-zinc-200 bg-white p-1 shadow-sm" role="tablist" aria-label="How to show the tables">
        {([["grid", "Tables", LayoutGrid], ["floor", "Floor plan", MapIcon]] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={view === key}
            onClick={() => {
              setView(key);
              storage.set("rm_tables_view", key);
            }}
            className={cn("inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition", view === key ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100")}
          >
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && data.length > 0 && view === "floor" && <FloorPlan tables={data} currency={currency} onSelect={setSelected} onSaved={reload} />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={<Table2 className="size-10" />} title="No tables yet" description="Add the tables in your restaurant; each one gets its own QR code." />
        </Card>
      )}

      {data && data.length > 0 && view === "grid" && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {data.map((t) => {
            const meta = STATUS_META[t.status];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected(t)}
                className={cn("group relative flex aspect-[4/3.4] flex-col rounded-2xl border-2 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md", meta.tile)}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("size-2.5 rounded-full", meta.dot)} />
                  {t.seats && (
                    <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                      <Users className="size-3.5" />{t.seats}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col items-center justify-center">
                  <span className="text-3xl font-bold tabular-nums tracking-tight text-zinc-900">{String(t.tableNumber).padStart(2, "0")}</span>
                  {t.name && <span className="max-w-full truncate text-xs text-zinc-500">{t.name}</span>}
                </div>
                <div className="text-center text-xs">
                  <span className="font-medium text-zinc-700">{meta.label}</span>
                  {t.activeBill && (
                    <span className="block tabular-nums text-zinc-600">
                      {money(t.activeBill.grandTotal, currency)} · {count(t.activeBill.orderCount, "order")}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Table detail / actions */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={selected ? tableLabel(selected.tableNumber) : ""} size="sm">
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_META[selected.status].tone}>{STATUS_META[selected.status].label}</Badge>
              {selected.name && <Badge>{selected.name}</Badge>}
              {selected.seats && <Badge>{selected.seats} seats</Badge>}
            </div>
            {selected.activeBill ? (
              <div className="rounded-lg border border-zinc-200 p-3 text-sm">
                <div className="flex justify-between"><span className="text-zinc-500">Active bill</span><span>{selected.activeBill.billNumber ?? "Open"}</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">Orders</span><span>{selected.activeBill.orderCount} ({count(selected.activeBill.itemCount, "item")})</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">Last order</span><span>{timeAgo(selected.activeBill.lastOrderAt)}</span></div>
                <div className="flex justify-between font-semibold"><span>{selected.activeBill.status === "Open" ? "Running total (est.)" : "Grand total"}</span><span className="tabular-nums">{money(selected.activeBill.grandTotal, currency)}</span></div>
                <Link href={`/admin/billing?bill=${selected.activeBill.id}`} className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-600 py-2 text-sm font-medium text-white hover:bg-orange-700">
                  <ReceiptIndianRupee className="size-4" /> Open in billing
                </Link>
              </div>
            ) : (
              <p className="text-sm text-zinc-500">No active bill. The next customer order from this table opens a new bill automatically.</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => { setFormError(null); setForm({ id: selected.id, tableNumber: String(selected.tableNumber), name: selected.name ?? "", seats: selected.seats ? String(selected.seats) : "", isActive: selected.isActive }); }}>
                Edit
              </Button>
              <Button variant="secondary" icon={<QrCode className="size-4" />} onClick={() => setQr(selected)}>QR code</Button>
              <Button variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => setRenewing(selected)}>New QR code</Button>
              <a
                href={links.table(selected.accessToken)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium text-zinc-800 shadow-sm hover:bg-zinc-50"
              >
                <ExternalLink className="size-4" /> Open menu
              </a>
              <Button variant="secondary" icon={<Power className="size-4" />} onClick={() => void toggleActive(selected)}>
                {selected.isActive ? "Deactivate" : "Activate"}
              </Button>
              <Button variant="secondary" className="text-red-600" icon={<Trash2 className="size-4" />} disabled={!!selected.activeBill} title={selected.activeBill ? "Close the active bill first" : undefined} onClick={() => setDeleting(selected)}>
                Delete
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit table" : "New table"}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={() => void save()} loading={saving} disabled={!form?.tableNumber}>Save</Button>
          </>
        }
      >
        {form && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            {formError && <ErrorBanner message={formError} />}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Table number">
                <Input type="number" min={1} max={9999} value={form.tableNumber} onChange={(e) => setForm({ ...form, tableNumber: e.target.value })} required autoFocus />
              </Field>
              <Field label="Seats">
                <Input type="number" min={1} max={100} value={form.seats} onChange={(e) => setForm({ ...form, seats: e.target.value })} />
              </Field>
            </div>
            <Field label="Name (optional)" hint='e.g. "Window", "Patio", "Family"'>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} />
            </Field>
          </form>
        )}
      </Modal>

      <Modal
        open={!!bulk}
        onClose={() => setBulk(null)}
        title="Add a range of tables"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBulk(null)}>Cancel</Button>
            <Button onClick={() => void saveBulk()} loading={saving}>Create</Button>
          </>
        }
      >
        {bulk && (
          <div className="space-y-4">
            {formError && <ErrorBanner message={formError} />}
            <div className="grid grid-cols-3 gap-3">
              <Field label="From"><Input type="number" min={1} value={bulk.from} onChange={(e) => setBulk({ ...bulk, from: e.target.value })} /></Field>
              <Field label="To"><Input type="number" min={1} value={bulk.to} onChange={(e) => setBulk({ ...bulk, to: e.target.value })} /></Field>
              <Field label="Seats"><Input type="number" min={1} value={bulk.seats} onChange={(e) => setBulk({ ...bulk, seats: e.target.value })} /></Field>
            </div>
            <p className="text-xs text-zinc-500">Numbers that already exist are skipped.</p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!qr}
        onClose={() => setQr(null)}
        title={qr ? `QR code — ${tableLabel(qr.tableNumber)}` : ""}
        size="sm"
        footer={
          <>
            {qr && links.ready && (
              <Button variant="secondary" icon={<Copy className="size-4" />} onClick={() => void copyLink(links.table(qr.accessToken))}>
                Copy link
              </Button>
            )}
            <Button icon={<Printer className="size-4" />} onClick={() => window.print()} disabled={!links.ready}>Print</Button>
          </>
        }
      >
        {qr && !links.ready && <LoadingBlock />}
        {qr && links.ready && (
          <div className="space-y-4">
            <LinkAddressNote links={links} what="This QR code and link" />
            <TableQrCard className="qr-print py-2" restaurant={settings.data?.name} tableNumber={qr.tableNumber} link={links.table(qr.accessToken)} />
            <p className="break-all text-center font-mono text-xs text-zinc-400 print:hidden">{links.table(qr.accessToken)}</p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!renewing}
        title="Make a new QR code?"
        confirmLabel="Make new QR code"
        tone="primary"
        loading={busy}
        onCancel={() => setRenewing(null)}
        onConfirm={() => void confirmRenew()}
        message={
          <p>
            The QR code printed for {renewing && tableLabel(renewing.tableNumber)} will stop working immediately. Print the new one and put it
            on the table. The table&apos;s current bill is not affected.
          </p>
        }
      />

      <ConfirmDialog
        open={!!deleting}
        title="Delete table?"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        message={<p>{deleting && tableLabel(deleting.tableNumber)} will be removed. Its past bills remain in reports.</p>}
      />

      {/* Only while the QR dialog is open: this page stays mounted (hidden) after navigating away, and a permanent rule
          would blank every other page's print-out, such as the Print QR codes sheet. */}
      {qr && <style>{`@media print { body * { visibility: hidden !important; } .qr-print, .qr-print * { visibility: visible !important; } .qr-print { position: fixed; inset: 0; justify-content: center; } }`}</style>}
    </>
  );
}
