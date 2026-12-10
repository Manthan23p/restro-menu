import { QrCode } from "lucide-react";

/**
 * Home page. The menu itself opens only from a table's QR code (/t/{token}), so every order belongs to the table
 * the guest is sitting at; this page just tells visitors where to look.
 */
export default function HomePage() {
  return (
    <main data-theme="modern-minimal" className="menu-root flex min-h-dvh flex-col items-center justify-center gap-5 p-8 text-center">
      <span className="flex size-20 items-center justify-center rounded-3xl bg-m-accent text-m-accent-contrast shadow-lg">
        <QrCode className="size-10" strokeWidth={1.75} />
      </span>
      <h1 className="menu-heading text-3xl">Welcome!</h1>
      <p className="max-w-xs text-base text-m-muted">
        Scan the QR code on your table to see the menu and place your order.
      </p>
    </main>
  );
}
