"use client";

import { ChefHat, ConciergeBell, Copy, QrCode, ReceiptIndianRupee, Save, Shuffle, Trash2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState, type ReactNode } from "react";
import { LinkAddressNote } from "@/components/admin/QrBits";
import { Badge, Button, ConfirmDialog, ErrorBanner, Input, LoadingBlock, Modal, PageHeader, useToast } from "@/components/admin/ui";
import { api, errorMessage } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { useApi } from "@/lib/hooks";
import { useLinks } from "@/lib/links";
import { STAFF_CHANGED_EVENT } from "@/lib/roles";
import type { StaffRole, StaffUser } from "@/lib/types";

const ROLES: { role: StaffRole; icon: ReactNode; does: string }[] = [
  { role: "Cashier", icon: <ReceiptIndianRupee className="size-5" />, does: "Prints bills once the kitchen is done, takes payment, frees tables." },
  { role: "Kitchen", icon: <ChefHat className="size-5" />, does: "Sees new orders and taps Ready when the food is done." },
  { role: "Waiter", icon: <ConciergeBell className="size-5" />, does: "Sees food that is ready and taps Done once it is served." },
];

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{8,32}$/;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** 32 random letters and digits from the browser's secure generator (no modulo bias: 248 = 4 × 62). */
function randomToken(): string {
  let out = "";
  while (out.length < 32) {
    const bytes = crypto.getRandomValues(new Uint8Array(48));
    for (const b of bytes) {
      if (b < 248 && out.length < 32) out += ALPHABET[b % 62];
    }
  }
  return out;
}

/**
 * The restaurant has one cashier, one kitchen and one waiter screen. Each opens with its own token, which the
 * admin types (or generates) here; the screen's link is {site}/{token}.
 */
export default function StaffPage() {
  const { data, error, loading, reload } = useApi<StaffUser[]>("/api/admin/staff");
  const links = useLinks();
  const [qrFor, setQrFor] = useState<StaffUser | null>(null);

  async function changed() {
    await reload();
    window.dispatchEvent(new Event(STAFF_CHANGED_EVENT)); // the sidebar shows a screen's link only once it has a token
  }

  return (
    <>
      <PageHeader
        title="Staff screens"
        description="One screen each for the cashier, the kitchen and the waiter. Set a token for a screen to switch it on; whoever opens its link sees only that screen."
      />

      {error && !data && <ErrorBanner message={error} onRetry={reload} />}
      {loading && <LoadingBlock />}
      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          {ROLES.map((r) => (
            <RoleCard
              key={r.role}
              {...r}
              user={data.find((u) => u.role === r.role && u.isActive) ?? null}
              link={(token) => (links.ready ? links.signIn(token) : "")}
              onChanged={changed}
              onShowQr={setQrFor}
            />
          ))}
        </div>
      )}

      <Modal open={!!qrFor} onClose={() => setQrFor(null)} title={qrFor ? `${qrFor.role} screen — QR code` : ""} size="sm">
        {qrFor && !links.ready && <LoadingBlock />}
        {qrFor && links.ready && (
          <div className="space-y-4 text-center">
            <LinkAddressNote links={links} what="This link" />
            <p className="text-sm text-zinc-600">
              Scan this with the {qrFor.role.toLowerCase()}&apos;s phone or tablet. It opens the <strong>{qrFor.role.toLowerCase()}</strong> screen and keeps
              it signed in.
            </p>
            <div className="flex justify-center">
              <QRCodeSVG value={links.signIn(qrFor.accessToken)} size={200} marginSize={2} level="M" />
            </div>
            <p className="break-all rounded-lg bg-zinc-50 p-2 font-mono text-xs text-zinc-600">{links.signIn(qrFor.accessToken)}</p>
          </div>
        )}
      </Modal>
    </>
  );
}

function RoleCard({
  role,
  icon,
  does,
  user,
  link,
  onChanged,
  onShowQr,
}: {
  role: StaffRole;
  icon: ReactNode;
  does: string;
  user: StaffUser | null;
  link: (token: string) => string;
  onChanged: () => Promise<void>;
  onShowQr: (user: StaffUser) => void;
}) {
  const toast = useToast();
  const saved = user?.accessToken ?? "";
  // The field follows the saved token until the admin edits it.
  const [draft, setDraft] = useState<string | null>(null);
  const token = draft ?? saved;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const valid = TOKEN_SHAPE.test(token);
  const dirty = token !== saved;

  async function save() {
    if (!valid) {
      setProblem("Use 8 to 32 characters: letters, digits, - or _ only (no spaces).");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await api.put(`/api/admin/staff/roles/${role}`, { token });
      toast.success(saved ? `${role} token changed. The old link no longer works.` : `${role} screen is on`);
      setDraft(null);
      await onChanged();
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await api.del(`/api/admin/staff/roles/${role}`);
      toast.success(`${role} screen switched off`);
      setDraft(null);
      setRemoving(false);
      await onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link(saved));
      toast.success("Link copied");
    } catch {
      toast.error("Copy failed. Select the link and copy it manually.");
    }
  }

  return (
    <section className="flex flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
      <div className="flex gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-700">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">{role}</h2>
            {user ? <Badge tone="green">On</Badge> : <Badge>Not set</Badge>}
          </div>
          <p className="text-sm text-zinc-500">{does}</p>
        </div>
      </div>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor={`token-${role}`} className="mb-1.5 block text-sm font-medium text-zinc-700">
          {role} token
        </label>
        <div className="flex gap-2">
          <Input
            id={`token-${role}`}
            value={token}
            onChange={(e) => {
              setDraft(e.target.value.trim());
              setProblem(null);
            }}
            maxLength={32}
            placeholder={`e.g. ${role.toLowerCase()}-2026`}
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
          <Button
            type="button"
            variant="secondary"
            icon={<Shuffle className="size-4" />}
            onClick={() => {
              setDraft(randomToken());
              setProblem(null);
            }}
            title="Fill in a random 32-character token"
          >
            Random
          </Button>
        </div>
        {problem ? (
          <p className="mt-1.5 text-xs text-red-600">{problem}</p>
        ) : (
          <p className="mt-1.5 text-xs text-zinc-500">8 to 32 letters, digits, - or _. Must be different for each screen.</p>
        )}
        <div className="mt-3 flex gap-2">
          <Button type="submit" icon={<Save className="size-4" />} loading={busy && !removing} disabled={!dirty || !token}>
            {saved ? "Change token" : "Save"}
          </Button>
          {dirty && saved && (
            <Button type="button" variant="ghost" onClick={() => { setDraft(null); setProblem(null); }}>
              Cancel
            </Button>
          )}
          {user && !dirty && (
            <Button type="button" variant="ghost" className="ml-auto text-red-600" icon={<Trash2 className="size-4" />} onClick={() => setRemoving(true)}>
              Remove
            </Button>
          )}
        </div>
      </form>

      {user && (
        <div className="mt-4 border-t border-zinc-100 pt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-400">Link for the {role.toLowerCase()}</p>
          <p className="mt-1 break-all rounded-lg bg-zinc-50 p-2 font-mono text-xs text-zinc-600">{link(saved) || "…"}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => void copy()} disabled={!link(saved)}>
              Copy link
            </Button>
            <Button size="sm" variant="secondary" icon={<QrCode className="size-3.5" />} onClick={() => onShowQr(user)}>
              QR code
            </Button>
            <span className="ml-auto text-xs text-zinc-400">{user.lastLoginAt ? `Last opened ${timeAgo(user.lastLoginAt)}` : "Not opened yet"}</span>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={removing}
        title={`Switch off the ${role.toLowerCase()} screen?`}
        message={`The ${role.toLowerCase()} link stops working and any device using it is signed out. You can set a new token any time.`}
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(false)}
      />
    </section>
  );
}
