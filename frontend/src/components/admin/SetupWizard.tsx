"use client";

import { ArrowRight, QrCode, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { Settings } from "@/lib/types";
import { Button, ErrorBanner, Field, Input } from "./ui";

/**
 * First-run setup, shown instead of the admin panel until it is done. Creates tables 1..N, each with its own
 * random QR code token; the customer menu opens only after this.
 */
export function SetupWizard({ onDone }: { onDone: () => Promise<void> }) {
  const settings = useApi<Settings>("/api/admin/settings");

  return (
    <div className="flex min-h-dvh items-center justify-center bg-zinc-50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="flex size-12 items-center justify-center rounded-xl bg-orange-600 text-white">
          <UtensilsCrossed className="size-6" />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Set up your restaurant</h1>
        <p className="mt-1 text-sm text-zinc-500">
          The customer menu stays closed until this is done. Each table gets its own QR code; guests scan it to see the menu and order
          for that table.
        </p>
        {settings.data ? (
          <SetupForm defaults={settings.data} onDone={onDone} />
        ) : settings.error ? (
          <div className="mt-6">
            <ErrorBanner message={settings.error} onRetry={settings.reload} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function SetupForm({ defaults, onDone }: { defaults: Settings; onDone: () => Promise<void> }) {
  const [name, setName] = useState(defaults.name);
  const [tables, setTables] = useState("10");
  const [currency, setCurrency] = useState(defaults.currencySymbol);
  const [tax, setTax] = useState(String(defaults.taxPercent));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tableCount = Number(tables);
  const valid = name.trim() !== "" && Number.isInteger(tableCount) && tableCount >= 1 && tableCount <= 200 && currency.trim() !== "";

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      await api.post("/api/admin/setup", {
        restaurantName: name.trim(),
        tableCount,
        currencySymbol: currency.trim(),
        taxPercent: Number(tax) || 0,
      });
      await onDone();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) void submit();
      }}
    >
      {error && <ErrorBanner message={error} />}
      <Field label="Restaurant name">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} required autoFocus />
      </Field>
      <Field label="How many tables do you have?" hint="Numbered 1, 2, 3 and so on. You can add, rename or remove tables later.">
        <Input type="number" min={1} max={200} value={tables} onChange={(e) => setTables(e.target.value)} required className="w-32 text-lg font-semibold" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Currency symbol">
          <Input value={currency} onChange={(e) => setCurrency(e.target.value)} maxLength={5} required />
        </Field>
        <Field label={`Tax (${defaults.taxLabel}) %`}>
          <Input type="number" min={0} max={100} step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
        </Field>
      </div>
      <div className="flex items-start gap-3 rounded-lg bg-orange-50 p-3 text-sm text-orange-900">
        <QrCode className="mt-0.5 size-5 shrink-0" />
        <p>
          {valid ? `${tableCount} QR codes will be created` : "QR codes will be created"}, one per table, ready to print on the next screen.
        </p>
      </div>
      <Button type="submit" size="lg" loading={saving} disabled={!valid} className="w-full">
        Create tables &amp; QR codes <ArrowRight className="size-4" />
      </Button>
    </form>
  );
}
