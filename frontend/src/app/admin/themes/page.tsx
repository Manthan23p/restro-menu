"use client";

import { Check, Eye, Monitor, Smartphone } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, ErrorBanner, LoadingBlock, PageHeader, Segmented, useToast } from "@/components/admin/ui";
import { DietIcon } from "@/components/menu/MenuBits";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { THEMES, type MenuTheme } from "@/lib/themes";
import type { Settings, ThemeKey } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ThemesPage() {
  const { data, error, loading, reload, setData } = useApi<Settings>("/api/admin/settings");
  const toast = useToast();
  const [preview, setPreview] = useState<ThemeKey | null>(null);
  const [device, setDevice] = useState<"mobile" | "desktop">("mobile");
  const [saving, setSaving] = useState<ThemeKey | null>(null);

  const current = data?.themeKey;
  const previewKey = preview ?? current ?? "modern-minimal";

  async function apply(key: ThemeKey) {
    setSaving(key);
    try {
      setData(await api.put<Settings>("/api/admin/settings/theme", { themeKey: key }));
      toast.success(`"${THEMES.find((t) => t.key === key)?.name}" is now live on the customer menu`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Menu themes"
        description="Themes change only how the menu looks — categories, items and prices stay the same. The selected theme applies to the customer menu immediately."
      />
      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && (
        <div className="grid gap-6 xl:grid-cols-[1fr_440px]">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            {THEMES.map((t) => (
              <ThemeCard
                key={t.key}
                theme={t}
                active={t.key === current}
                previewing={t.key === previewKey}
                saving={saving === t.key}
                onPreview={() => setPreview(t.key)}
                onApply={() => void apply(t.key)}
              />
            ))}
          </div>

          <div className="min-w-0 xl:sticky xl:top-6 xl:self-start">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Live preview</p>
                  <p className="text-xs text-zinc-500">{THEMES.find((t) => t.key === previewKey)?.name} · ordering disabled</p>
                </div>
                <Segmented
                  value={device}
                  onChange={setDevice}
                  options={[
                    { value: "mobile", label: <Smartphone className="size-4" aria-label="Mobile" /> },
                    { value: "desktop", label: <Monitor className="size-4" aria-label="Desktop" /> },
                  ]}
                />
              </div>
              <div className="flex justify-center overflow-hidden rounded-xl bg-zinc-100 p-3">
                {device === "mobile" ? (
                  <div className="h-[700px] w-full max-w-[360px] overflow-clip rounded-[2rem] border-[6px] border-zinc-900 bg-white shadow-xl">
                    <iframe key={`m-${previewKey}`} src={`/preview?theme=${previewKey}`} title="Menu preview" className="h-full w-full" />
                  </div>
                ) : (
                  <div className="relative h-[420px] w-[400px] shrink-0 overflow-clip rounded-lg border border-zinc-300 bg-white shadow-xl">
                    <iframe
                      key={`d-${previewKey}`}
                      src={`/preview?theme=${previewKey}`}
                      title="Menu preview (desktop)"
                      className="absolute left-0 top-0 max-w-none origin-top-left"
                      style={{ width: 1200, height: 1260, transform: "scale(0.3333)" }}
                    />
                  </div>
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <a href={`/preview?theme=${previewKey}`} target="_blank" rel="noreferrer" className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white text-sm font-medium hover:bg-zinc-50">
                  <Eye className="size-4" /> Open full preview
                </a>
                {previewKey !== current && (
                  <Button className="flex-1" loading={saving === previewKey} onClick={() => void apply(previewKey)}>Apply this theme</Button>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function ThemeCard({
  theme,
  active,
  previewing,
  saving,
  onPreview,
  onApply,
}: {
  theme: MenuTheme;
  active: boolean;
  previewing: boolean;
  saving: boolean;
  onPreview: () => void;
  onApply: () => void;
}) {
  return (
    <Card className={cn("min-w-0 overflow-hidden transition", previewing && "ring-2 ring-orange-500")}>
      {/* Miniature rendered with the theme's real tokens */}
      <button type="button" onClick={onPreview} className="block w-full text-left" aria-label={`Preview ${theme.name}`}>
        <div data-theme={theme.key} className="menu-root p-4">
          <div className="menu-page rounded-m p-4">
            <p className="text-[10px] uppercase tracking-[0.3em] text-m-muted">Main Course</p>
            <p className="menu-heading text-xl">Today&apos;s specials</p>
            <div className="mt-3 space-y-2">
              {[
                ["Paneer Tikka", "₹220", "Veg"],
                ["Butter Chicken", "₹320", "NonVeg"],
              ].map(([name, price, diet]) => (
                <div key={name} className="flex items-center gap-2 rounded-m border border-m-border bg-m-surface px-3 py-2 text-sm">
                  <DietIcon type={diet as "Veg" | "NonVeg"} />
                  <span className="menu-heading flex-1 text-[13px]">{name}</span>
                  <span className="font-semibold text-m-accent">{price}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 inline-flex rounded-full bg-m-accent px-3 py-1 text-xs font-semibold text-m-accent-contrast">Proceed to Order</div>
          </div>
        </div>
      </button>
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">{theme.name}</h3>
          {active && <Badge tone="green"><Check className="size-3" /> Active</Badge>}
        </div>
        <p className="text-sm text-zinc-500">{theme.description}</p>
        <div className="flex items-center gap-1.5">
          {theme.swatches.map((s, i) => (
            <span key={i} className="size-5 rounded-full border border-zinc-200" style={{ background: s }} title={s} />
          ))}
          <span className="ml-2 text-xs text-zinc-500">{theme.fontLabel}</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" icon={<Eye className="size-3.5" />} onClick={onPreview}>Preview</Button>
          <Button size="sm" disabled={active} loading={saving} onClick={onApply}>{active ? "Current theme" : "Apply"}</Button>
        </div>
      </div>
    </Card>
  );
}
