"use client";

import { Pencil, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Field,
  IconButton,
  ImageField,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Textarea,
  Toggle,
  useToast,
} from "@/components/admin/ui";
import { DietIcon } from "@/components/menu/MenuBits";
import { api, errorMessage } from "@/lib/api";
import { count, money } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import type { Category, DietType, MenuItem, Settings } from "@/lib/types";
import { sizedImage } from "@/lib/utils";

interface FormState {
  id?: number;
  categoryId: number;
  name: string;
  description: string;
  price: string;
  dietType: DietType;
  imageUrl: string | null;
  isAvailable: boolean;
}

const DIET_OPTIONS: { value: DietType; label: string }[] = [
  { value: "Veg", label: "Veg" },
  { value: "NonVeg", label: "Non-veg" },
  { value: "Egg", label: "Egg" },
  { value: "NotApplicable", label: "N/A" },
];

function initialCategoryFilter(): string {
  if (typeof window === "undefined") return "all";
  return new URLSearchParams(window.location.search).get("category") ?? "all";
}

export default function MenuItemsPage() {
  const items = useApi<MenuItem[]>("/api/admin/menu-items");
  const categories = useApi<Category[]>("/api/admin/categories");
  const settings = useApi<Settings>("/api/admin/settings");
  const toast = useToast();
  const currency = settings.data?.currencySymbol ?? "₹";

  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [availability, setAvailability] = useState<"all" | "available" | "unavailable">("all");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<MenuItem | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (items.data ?? []).filter(
      (i) =>
        (categoryFilter === "all" || String(i.categoryId) === categoryFilter) &&
        (availability === "all" || (availability === "available") === i.isAvailable) &&
        (!term || i.name.toLowerCase().includes(term) || (i.description ?? "").toLowerCase().includes(term)),
    );
  }, [items.data, categoryFilter, availability, search]);

  const grouped = useMemo(() => {
    const order = new Map((categories.data ?? []).map((c, idx) => [c.id, idx]));
    const groups = new Map<number, { name: string; items: MenuItem[] }>();
    for (const item of filtered) {
      if (!groups.has(item.categoryId)) groups.set(item.categoryId, { name: item.categoryName, items: [] });
      groups.get(item.categoryId)!.items.push(item);
    }
    return [...groups.entries()]
      .sort((a, b) => (order.get(a[0]) ?? 0) - (order.get(b[0]) ?? 0))
      .map(([id, g]) => ({ id, ...g, items: g.items.sort((a, b) => a.price - b.price || a.name.localeCompare(b.name)) }));
  }, [filtered, categories.data]);

  function openNew() {
    const firstCategory = categoryFilter !== "all" ? Number(categoryFilter) : categories.data?.[0]?.id ?? 0;
    setFormError(null);
    setForm({ categoryId: firstCategory, name: "", description: "", price: "", dietType: "Veg", imageUrl: null, isAvailable: true });
  }

  function openEdit(i: MenuItem) {
    setFormError(null);
    setForm({
      id: i.id,
      categoryId: i.categoryId,
      name: i.name,
      description: i.description ?? "",
      price: String(i.price),
      dietType: i.dietType,
      imageUrl: i.imageUrl,
      isAvailable: i.isAvailable,
    });
  }

  async function save() {
    if (!form) return;
    const price = Number(form.price);
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) {
      setFormError("Please enter a valid price.");
      return;
    }
    setSaving(true);
    setFormError(null);
    const body = {
      categoryId: form.categoryId,
      name: form.name,
      description: form.description || null,
      price: Math.round(price * 100) / 100,
      dietType: form.dietType,
      imageUrl: form.imageUrl,
      isAvailable: form.isAvailable,
    };
    try {
      if (form.id) await api.put(`/api/admin/menu-items/${form.id}`, body);
      else await api.post("/api/admin/menu-items", body);
      toast.success(form.id ? "Item updated — the menu shows the new details for new orders" : "Item added to the menu");
      setForm(null);
      await items.reload();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function setAvailable(item: MenuItem, value: boolean) {
    try {
      await api.patch(`/api/admin/menu-items/${item.id}/availability`, { value });
      toast.success(value ? `${item.name} is available` : `${item.name} marked unavailable`);
      await items.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/api/admin/menu-items/${deleting.id}`);
      toast.success(`Deleted ${deleting.name}`);
      setDeleting(null);
      await items.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const noCategories = categories.data && categories.data.length === 0;

  return (
    <>
      <PageHeader
        title="Menu items"
        description="Items appear automatically on their category's menu page, sorted by ascending price. Price changes apply to new orders only."
        actions={<Button icon={<Plus className="size-4" />} onClick={openNew} disabled={!categories.data || noCategories}>Add item</Button>}
      />

      <Card className="mb-4 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search items…" className="pl-9" />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-auto min-w-44">
            <option value="all">All categories</option>
            {categories.data?.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Segmented
            value={availability}
            onChange={setAvailability}
            options={[
              { value: "all", label: "All" },
              { value: "available", label: "Available" },
              { value: "unavailable", label: "Unavailable" },
            ]}
          />
        </div>
      </Card>

      {(items.error || categories.error) && <ErrorBanner message={items.error ?? categories.error ?? ""} onRetry={() => { void items.reload(); void categories.reload(); }} />}
      {(items.loading || categories.loading) && <LoadingBlock />}
      {noCategories && (
        <Card><EmptyState icon={<UtensilsCrossed className="size-10" />} title="Create a category first" description="Menu items belong to categories." /></Card>
      )}
      {items.data && !noCategories && grouped.length === 0 && (
        <Card><EmptyState icon={<UtensilsCrossed className="size-10" />} title="No items found" description="Try a different filter, or add a new item." action={<Button onClick={openNew}>Add item</Button>} /></Card>
      )}

      <div className="space-y-6">
        {grouped.map((g) => (
          <Card key={g.id}>
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <h2 className="font-semibold">{g.name}</h2>
              <span className="text-sm text-zinc-500">{count(g.items.length, "item")} · sorted by price</span>
            </div>
            <ul className="divide-y divide-zinc-100">
              {g.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                  <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                    {i.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={sizedImage(i.imageUrl, 160) ?? undefined} alt="" className="h-full w-full object-cover" loading="lazy" />
                    )}
                  </div>
                  {/* On a phone the name takes the first line and the price and buttons move to a second one. */}
                  <div className="min-w-0 flex-1 basis-[calc(100%-4.25rem)] sm:basis-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <DietIcon type={i.dietType} />
                      <span className="font-medium">{i.name}</span>
                      {!i.isAvailable && <Badge tone="zinc">Unavailable</Badge>}
                    </div>
                    {i.description && <p className="mt-0.5 line-clamp-1 text-sm text-zinc-500">{i.description}</p>}
                  </div>
                  <span className="ml-[4.25rem] mr-auto font-semibold tabular-nums sm:ml-0 sm:mr-0 sm:w-24 sm:text-right">{money(i.price, currency)}</span>
                  <Toggle checked={i.isAvailable} onChange={(v) => void setAvailable(i, v)} label={i.isAvailable ? "Available" : "Unavailable"} />
                  <IconButton label="Edit" onClick={() => openEdit(i)}><Pencil className="size-4" /></IconButton>
                  <IconButton label="Delete" onClick={() => setDeleting(i)} className="hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></IconButton>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit menu item" : "New menu item"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={() => void save()} loading={saving} disabled={!form?.name.trim() || !form?.categoryId}>Save</Button>
          </>
        }
      >
        {form && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            {formError && <ErrorBanner message={formError} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name">
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={150} required autoFocus />
              </Field>
              <Field label="Category">
                <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.isActive ? "" : " (hidden)"}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Description">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={1000} rows={3} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Price (${currency})`} hint="Previously placed orders keep their original price.">
                <Input type="number" inputMode="decimal" min={0} step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required />
              </Field>
              <div>
                <span className="mb-1.5 block text-sm font-medium text-zinc-700">Food type</span>
                <Segmented
                  value={form.dietType}
                  onChange={(v) => setForm({ ...form, dietType: v })}
                  options={DIET_OPTIONS.map((o) => ({ value: o.value, label: <span className="inline-flex items-center gap-1.5"><DietIcon type={o.value} />{o.label}</span> }))}
                />
              </div>
            </div>
            <ImageField label="Item image (optional)" value={form.imageUrl} onChange={(url) => setForm({ ...form, imageUrl: url })} />
            <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Available to order</p>
                <p className="text-xs text-zinc-500">Unavailable items stay visible on the menu but cannot be selected.</p>
              </div>
              <Toggle checked={form.isAvailable} onChange={(v) => setForm({ ...form, isAvailable: v })} label="Available" />
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete menu item?"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        message={<p><strong>{deleting?.name}</strong> will be removed from the menu. Past orders keep their own copy of the item and price.</p>}
      />
    </>
  );
}
