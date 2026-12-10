"use client";

import { ReceiptIndianRupee } from "lucide-react";
import { BillingWorkspace } from "@/components/billing/BillingWorkspace";
import { StaffShell } from "@/components/staff/StaffShell";

/** Cashier screen: table bills, finalize & print once the kitchen is done, payment and new sessions. */
export default function CashierPage() {
  return (
    <StaffShell screen="Cashier" icon={<ReceiptIndianRupee className="size-5" />}>
      {() => <BillingWorkspace showHeader={false} />}
    </StaffShell>
  );
}
