"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { LinkAddressNote, TableQrCard } from "@/components/admin/QrBits";
import { Button, ErrorBanner, LoadingBlock, PageHeader } from "@/components/admin/ui";
import { useApi } from "@/lib/hooks";
import { useLinks } from "@/lib/links";
import type { RestaurantTable, Settings } from "@/lib/types";

/** Every active table's QR code on one printable sheet (cut along the dashed lines). */
export default function PrintQrCodesPage() {
  const tables = useApi<RestaurantTable[]>("/api/admin/tables");
  const settings = useApi<Settings>("/api/admin/settings");
  const links = useLinks();
  const active = (tables.data ?? []).filter((t) => t.isActive);

  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title="Print QR codes"
          description="One card per active table. Print, cut along the dashed lines and place each card on its table."
          actions={
            <>
              <Link href="/admin/tables" className="inline-flex h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-medium shadow-sm hover:bg-zinc-50">
                <ArrowLeft className="size-4" /> Tables
              </Link>
              <Button icon={<Printer className="size-4" />} onClick={() => window.print()} disabled={active.length === 0 || !links.ready}>
                Print
              </Button>
            </>
          }
        />
        <div className="mb-5">
          <LinkAddressNote links={links} />
        </div>
      </div>

      {tables.error && !tables.data && <ErrorBanner message={tables.error} onRetry={tables.reload} />}
      {(tables.loading || !links.ready) && <LoadingBlock />}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-0">
        {links.ready && active.map((t) => (
          <TableQrCard
            key={t.id}
            restaurant={settings.data?.name}
            tableNumber={t.tableNumber}
            link={links.table(t.accessToken)}
            className="break-inside-avoid rounded-2xl border-2 border-dashed border-zinc-300 bg-white p-6 print:rounded-none"
          />
        ))}
      </div>
    </>
  );
}
