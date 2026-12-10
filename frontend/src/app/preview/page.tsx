import type { Metadata } from "next";
import { Loader2 } from "lucide-react";
import { Suspense } from "react";
import { PreviewMenu } from "./PreviewMenu";

export const metadata: Metadata = {
  title: "Theme preview",
  robots: { index: false, follow: false },
};

/** Theme preview used by the admin's Menu Themes page: /preview?theme={key}. Ordering is disabled. */
export default function PreviewPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="modern-minimal" className="menu-root flex h-dvh items-center justify-center">
          <Loader2 className="size-8 animate-spin text-m-muted" aria-label="Loading preview" />
        </div>
      }
    >
      <PreviewMenu />
    </Suspense>
  );
}
