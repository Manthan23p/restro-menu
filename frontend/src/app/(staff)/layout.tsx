import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff",
  robots: { index: false, follow: false },
};

/** Cashier, kitchen and waiter screens. Each page checks the signed-in role itself (see StaffShell). */
export default function StaffLayout({ children }: LayoutProps<"/">) {
  return children;
}
