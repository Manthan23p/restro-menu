"use client";

import { Copy, KeyRound, Save, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  ErrorBanner,
  Field,
  ImageField,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  Textarea,
  useToast,
} from "@/components/admin/ui";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { THEMES } from "@/lib/themes";
import type { Settings, ThemeKey } from "@/lib/types";

type Form = Omit<Settings, "availableThemes" | "updatedAt" | "taxPercent"> & { taxPercent: string };

function toForm(s: Settings): Form {
  return { ...s, taxPercent: String(s.taxPercent) };
}

export default function SettingsPage() {
  const { data, error, loading, reload } = useApi<Settings>("/api/admin/settings");
  return (
    <>
      <PageHeader title="Settings" description="Restaurant details printed on receipts and shown on the customer menu." />
      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && <SettingsForm key={data.updatedAt} initial={data} onSaved={reload} />}
      <AdminAccessCard />
    </>
  );
}

function SettingsForm({ initial, onSaved }: { initial: Settings; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Form>(() => toForm(initial));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const toast = useToast();

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: keyof Form) => (e: { target: { value: string } }) => set(key, e.target.value as never);

  async function save() {
    const tax = Number(form.taxPercent);
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      setFormError("Tax must be a number between 0 and 100.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const blank = (v: string | null) => (v && v.trim() ? v.trim() : null);
    try {
      await api.put("/api/admin/settings", {
        name: form.name,
        tagline: blank(form.tagline),
        logoUrl: form.logoUrl,
        address: blank(form.address),
        phone: blank(form.phone),
        email: blank(form.email),
        currencySymbol: form.currencySymbol,
        taxPercent: tax,
        taxLabel: form.taxLabel,
        taxRegistrationNumber: blank(form.taxRegistrationNumber),
        receiptFooter: blank(form.receiptFooter),
        themeKey: form.themeKey,
      });
      toast.success("Settings saved");
      await onSaved();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {formError && <ErrorBanner message={formError} />}
      <Card>
        <CardHeader title="Restaurant profile" />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Restaurant name"><Input value={form.name} onChange={text("name")} maxLength={150} required /></Field>
          <Field label="Tagline"><Input value={form.tagline ?? ""} onChange={text("tagline")} maxLength={200} placeholder="Fresh flavours, served with love" /></Field>
          <Field label="Address" className="md:col-span-2"><Textarea value={form.address ?? ""} onChange={text("address")} maxLength={500} rows={2} /></Field>
          <Field label="Contact number"><Input value={form.phone ?? ""} onChange={text("phone")} maxLength={50} /></Field>
          <Field label="Email"><Input type="email" value={form.email ?? ""} onChange={text("email")} maxLength={150} /></Field>
          <div className="md:col-span-2">
            <ImageField label="Logo" value={form.logoUrl} onChange={(url) => set("logoUrl", url)} hint="Square images look best. Shown on the menu cover and header." />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Billing & receipts" />
        <div className="grid gap-4 p-5 md:grid-cols-3">
          <Field label="Currency symbol"><Input value={form.currencySymbol} onChange={text("currencySymbol")} maxLength={5} required /></Field>
          <Field label="Tax percentage" hint="0 for no tax. Applied when a bill is finalized.">
            <Input type="number" min={0} max={100} step="0.01" value={form.taxPercent} onChange={text("taxPercent")} />
          </Field>
          <Field label="Tax label"><Input value={form.taxLabel} onChange={text("taxLabel")} maxLength={30} required placeholder="GST" /></Field>
          <Field label="Tax registration no. (optional)" hint="e.g. GSTIN, printed on receipts"><Input value={form.taxRegistrationNumber ?? ""} onChange={text("taxRegistrationNumber")} maxLength={50} /></Field>
          <Field label="Receipt footer message" className="md:col-span-2"><Input value={form.receiptFooter ?? ""} onChange={text("receiptFooter")} maxLength={300} placeholder="Thank you! Visit again." /></Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="Customer menu" />
        <div className="grid gap-4 p-5 md:grid-cols-2">
          <Field label="Menu theme" hint={<>Compare themes with a live preview on the <Link href="/admin/themes" className="text-orange-600 hover:underline">Menu Themes</Link> page.</>}>
            <Select value={form.themeKey} onChange={(e) => set("themeKey", e.target.value as ThemeKey)}>
              {THEMES.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
            </Select>
          </Field>
        </div>
      </Card>

      <div className="sticky bottom-4 z-10 flex justify-end">
        <Button type="submit" size="lg" icon={<Save className="size-4" />} loading={saving} className="shadow-lg">Save settings</Button>
      </div>
    </form>
  );
}

function AdminAccessCard() {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ token: string; adminUrl: string } | null>(null);
  const toast = useToast();

  async function regenerate() {
    setBusy(true);
    try {
      const r = await api.post<{ token: string; adminUrl: string }>("/api/admin/auth/regenerate-token");
      // Show the link for the restaurant's own domain (the one used right now).
      setResult({ token: r.token, adminUrl: `${window.location.origin}/${r.token}` });
      setConfirm(false);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mt-8">
      <CardHeader title="Admin access" subtitle="The admin panel opens from a private link: your restaurant address followed by a secret 32-character token." />
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex max-w-2xl gap-3 text-sm text-zinc-600">
          <KeyRound className="mt-0.5 size-5 shrink-0 text-zinc-400" />
          <p>
            If the admin link may have been shared with someone who should not have it, generate a new one. The old link and every other signed-in
            admin session stop working immediately. The token is stored in the API&apos;s <code className="rounded bg-zinc-100 px-1">appsettings.json</code>.
          </p>
        </div>
        <Button variant="danger" icon={<ShieldAlert className="size-4" />} onClick={() => setConfirm(true)}>Regenerate admin link</Button>
      </div>

      <ConfirmDialog
        open={confirm}
        title="Regenerate the admin link?"
        confirmLabel="Regenerate"
        loading={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void regenerate()}
        message={<p>The current admin link will stop working. You stay signed in on this device. Make sure to save the new link.</p>}
      />

      <Modal open={!!result} onClose={() => setResult(null)} title="New admin link" footer={<Button onClick={() => setResult(null)}>I have saved it</Button>}>
        {result && (
          <div className="space-y-3 text-sm">
            <p className="text-zinc-600">Save this link somewhere safe (it is shown only now). Bookmark it on the cashier&apos;s device.</p>
            <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3">
              <code className="flex-1 break-all font-mono text-xs">{result.adminUrl}</code>
              <Button
                size="sm"
                variant="secondary"
                icon={<Copy className="size-3.5" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(result.adminUrl).then(
                    () => toast.success("Copied"),
                    () => toast.error("Copy failed — select and copy manually"),
                  );
                }}
              >
                Copy
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}
