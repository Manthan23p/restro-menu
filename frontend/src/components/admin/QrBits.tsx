"use client";

import { TriangleAlert, Wifi } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { tableLabel } from "@/lib/format";
import { isLocalOrigin, type Links } from "@/lib/links";
import { cn } from "@/lib/utils";

/** A printable table card: restaurant name, the table's QR code and its number. */
export function TableQrCard({ restaurant, tableNumber, link, className }: { restaurant?: string; tableNumber: number; link: string; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 text-center", className)}>
      {restaurant && <p className="text-lg font-semibold">{restaurant}</p>}
      <QRCodeSVG value={link} size={200} marginSize={2} level="M" />
      <p className="text-2xl font-bold tabular-nums">{tableLabel(tableNumber)}</p>
      <p className="text-sm text-zinc-500">Scan to see the menu and order</p>
    </div>
  );
}

/**
 * Shown while the panel is open on localhost: says which address phones will get, or warns when no network address
 * was found (then the links point to localhost, which phones can't open).
 */
export function LinkAddressNote({ links, what = "These QR codes" }: { links: Links; what?: string }) {
  if (!links.ready || !isLocalOrigin()) return null;
  if (links.source === "browser") {
    return (
      <div className="flex gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200 print:hidden">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
        <p>
          {what} point to <strong>{links.origin}</strong>, which phones can&apos;t open, and this computer&apos;s network address
          could not be found. Connect it to the restaurant Wi-Fi and reload, or set <code>PUBLIC_SITE_URL</code> for the frontend.
        </p>
      </div>
    );
  }
  return (
    <div className="flex gap-3 rounded-lg bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200 print:hidden">
      <Wifi className="mt-0.5 size-4 shrink-0" />
      {links.source === "network" ? (
        <p>
          {what} use <strong>{links.origin}</strong>, this computer&apos;s network address, so phones on the same Wi-Fi can open
          them. You can keep using localhost here.
        </p>
      ) : (
        <p>
          {what} use <strong>{links.origin}</strong> (set by <code>PUBLIC_SITE_URL</code>).
        </p>
      )}
    </div>
  );
}
