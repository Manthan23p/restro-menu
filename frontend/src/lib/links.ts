import { useEffect, useState } from "react";

/**
 * Links that go on QR codes and staff sign-in messages.
 *
 * They must open on a phone, so they don't always use the address the admin panel is open on: when the panel is on
 * localhost, the server (GET /admin/link-origin) supplies this computer's network address instead, e.g.
 * http://192.168.0.59:3000. Setting PUBLIC_SITE_URL on the frontend server pins the address (a real domain).
 */
export type LinkSource = "configured" | "network" | "browser";

interface LinkOrigin {
  origin: string;
  source: LinkSource;
}

let pending: Promise<LinkOrigin> | null = null;

function loadLinkOrigin(): Promise<LinkOrigin> {
  const browser: LinkOrigin = { origin: window.location.origin, source: "browser" };
  pending ??= fetch("/admin/link-origin", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<{ origin?: string | null; source?: string | null }>) : null))
    .then((d): LinkOrigin => (d?.origin ? { origin: d.origin, source: d.source === "configured" ? "configured" : "network" } : browser))
    .catch(() => {
      pending = null; // try again next time
      return browser;
    });
  return pending;
}

export interface Links {
  /** False until the address is known; don't render or print QR codes before then. */
  ready: boolean;
  origin: string;
  source: LinkSource | null;
  /** The menu for one table: what its QR code opens. */
  table(token: string): string;
  /** A staff member's (or the admin's) personal sign-in link. */
  signIn(token: string): string;
}

export function useLinks(): Links {
  const [value, setValue] = useState<LinkOrigin | null>(null);
  useEffect(() => {
    let live = true;
    void loadLinkOrigin().then((v) => {
      if (live) setValue(v);
    });
    return () => {
      live = false;
    };
  }, []);
  const origin = value?.origin ?? "";
  return {
    ready: value !== null,
    origin,
    source: value?.source ?? null,
    table: (token) => `${origin}/t/${token}`,
    signIn: (token) => `${origin}/${token}`,
  };
}

/** True when the panel is open on localhost (this computer only). */
export function isLocalOrigin(): boolean {
  if (typeof window === "undefined") return false;
  return ["localhost", "127.0.0.1", "[::1]", "::1"].includes(window.location.hostname);
}
