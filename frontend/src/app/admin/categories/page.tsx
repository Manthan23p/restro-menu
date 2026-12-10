"use client";

import { ArrowDown, ArrowUp, FolderTree, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
  Textarea,
  Toggle,
  useToast,
} from "@/components/admin/ui";
import { count } from "@/lib/format";
import { api, errorMessage } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { Category } from "@/lib/types";
import { sizedImage } from "@/lib/utils";

interface FormState {
  id?: number;
  name: string;
  description: string;
  icon: string;
  imageUrl: string | null;
  isActive: boolean;
}

const EMPTY: FormState = { name: "", description: "", icon: "", imageUrl: null, isActive: true };

export default function CategoriesPage() {
  const { data, error, loading, reload, setData } = useApi<Category[]>("/api/admin/categories");
  const toast = useToast();
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!form) return;
    setSaving(true);
    setFormError(null);
    const body = {
      name: form.name,
      description: form.description || null,
      icon: form.icon || null,
      imageUrl: form.imageUrl,
      isActive: form.isActive,
    };
    try {
      if (form.id) await api.put(`/api/admin/categories/${form.id}`, body);
      else await api.post("/api/admin/categories", body);
      toast.success(form.id ? "Category updated" : "Category created");
      setForm(null);
      await reload();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function move(index: number, delta: number) {
    if (!data) return;
    const target = index + delta;
    if (target < 0 || target >= data.length) return;
    const ordered = [...data];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setData(ordered); // optimistic
    try {
      setData(await api.put<Category[]>("/api/admin/categories/reorder", { orderedIds: ordered.map((c) => c.id) }));
    } catch (e) {
      toast.error(errorMessage(e));
      await reload();
    }
  }

  async function toggleActive(c: Category, value: boolean) {
    try {
      await api.patch(`/api/admin/categories/${c.id}/active`, { value });
      toast.success(value ? `"${c.name}" is visible on the menu` : `"${c.name}" is hidden from the menu`);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.del(`/api/admin/categories/${deleting.id}`);
      toast.success(`Deleted "${deleting.name}"`);
      setDeleting(null);
      await reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Categories"
        description="Each active category with at least one item becomes a page of the customer menu, in this order."
        actions={<Button icon={<Plus className="size-4" />} onClick={() => { setFormError(null); setForm(EMPTY); }}>Add category</Button>}
      />
      {error && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && data.length === 0 && (
        <Card>
          <EmptyState icon={<FolderTree className="size-10" />} title="No categories yet" description="Create categories like Starters, Pizza or Beverages." action={<Button onClick={() => setForm(EMPTY)}>Add category</Button>} />
        </Card>
      )}
      {data && data.length > 0 && (
        <Card>
          <ul className="divide-y divide-zinc-100">
            {data.map((c, i) => (
              <li key={c.id} className="flex flex-wrap items-center gap-4 px-4 py-3 sm:flex-nowrap">
                <div className="flex flex-col">
                  <IconButton label="Move up" disabled={i === 0} onClick={() => void move(i, -1)}><ArrowUp className="size-4" /></IconButton>
                  <IconButton label="Move down" disabled={i === data.length - 1} onClick={() => void move(i, 1)}><ArrowDown className="size-4" /></IconButton>
                </div>
                <span className="w-6 text-center text-sm tabular-nums text-zinc-400">{i + 1}</span>
                <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-zinc-100 text-2xl">
                  {c.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={sizedImage(c.imageUrl, 160) ?? undefined} alt="" className="h-full w-full object-cover" />
                  ) : (
                    c.icon || "🍽️"
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.icon} {c.name}</span>
                    {!c.isActive && <Badge tone="zinc">Hidden</Badge>}
                    {c.isActive && c.itemCount === 0 && <Badge tone="amber">No items — not shown</Badge>}
                  </div>
                  {c.description && <p className="mt-0.5 line-clamp-1 text-sm text-zinc-500">{c.description}</p>}
                </div>
                <Link href={`/admin/menu-items?category=${c.id}`} className="text-sm text-zinc-600 hover:text-orange-600">
                  {count(c.itemCount, "item")}{c.availableItemCount < c.itemCount && <span className="text-zinc-400"> ({c.availableItemCount} available)</span>}
                </Link>
                <div className="flex items-center gap-2">
                  <Toggle checked={c.isActive} onChange={(v) => void toggleActive(c, v)} label={c.isActive ? "Enabled" : "Disabled"} />
                  <IconButton label="Edit" onClick={() => { setFormError(null); setForm({ id: c.id, name: c.name, description: c.description ?? "", icon: c.icon ?? "", imageUrl: c.imageUrl, isActive: c.isActive }); }}>
                    <Pencil className="size-4" />
                  </IconButton>
                  <IconButton label="Delete" onClick={() => setDeleting(c)} className="hover:bg-red-50 hover:text-red-600">
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit category" : "New category"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={() => void save()} loading={saving} disabled={!form?.name.trim()}>Save</Button>
          </>
        }
      >
        {form && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            {formError && <ErrorBanner message={formError} />}
            <div className="grid grid-cols-[1fr_96px] gap-3">
              <Field label="Name">
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} required autoFocus placeholder="e.g. Starters" />
              </Field>
              <Field label="Icon" hint="Emoji">
                <Input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} maxLength={8} placeholder="🍕" className="text-center text-lg" />
              </Field>
            </div>
            <Field label="Description" hint="Shown under the page title on the menu.">
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={500} rows={3} />
            </Field>
            <ImageField label="Category image (optional)" value={form.imageUrl} onChange={(url) => setForm({ ...form, imageUrl: url })} hint="Used as the page banner in some themes." />
            <div className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium">Show on customer menu</p>
                <p className="text-xs text-zinc-500">Disabled categories are hidden but keep their items.</p>
              </div>
              <Toggle checked={form.isActive} onChange={(v) => setForm({ ...form, isActive: v })} label="Show on menu" />
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title="Delete category?"
        confirmLabel="Delete"
        loading={busy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
        message={
          <>
            <p>
              <strong>{deleting?.name}</strong>
              {deleting && deleting.itemCount > 0 ? ` and its ${deleting.itemCount} menu items will be removed from the menu.` : " will be removed."}
            </p>
            <p className="mt-2">Past orders and bills are not affected.</p>
          </>
        }
      />
    </>
  );
}
