import type { Metadata } from "next";
import { Suspense } from "react";
import { ReceiptView } from "./ReceiptView";

export const metadata: Metadata = {
  title: "Receipt",
  robots: { index: false, follow: false },
};

/**
 * Printable receipt for a bill (staff only — the data comes from an admin endpoint).
 * The bill id is only known per request, so the static shell holds the fallback and the receipt streams in.
 */
export default function ReceiptPage() {
  return (
    <Suspense fallback={<p style={{ padding: 16, fontFamily: "system-ui" }}>Loading receipt…</p>}>
      <ReceiptView />
    </Suspense>
  );
}
