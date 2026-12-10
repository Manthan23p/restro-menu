import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { Suspense } from "react";
import { TableMenu } from "./TableMenu";

export const metadata: Metadata = {
  title: "Menu",
  robots: { index: false, follow: false },
};

/**
 * The menu for one table, opened from that table's QR code: /t/{token}.
 * The token is only known per request, so the static shell holds the spinner and the menu streams in.
 */
export default function TableMenuPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="modern-minimal" className="menu-root flex h-dvh items-center justify-center">
          <Loader2 className="size-8 animate-spin text-m-muted" aria-label="Loading menu" />
        </div>
      }
    >
      <TableMenu />
    </Suspense>
  );
}
