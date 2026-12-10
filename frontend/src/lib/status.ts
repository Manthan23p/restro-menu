import type { BillStatus, KitchenStatus, PaymentStatus, TableStatus } from "./types";

type Tone = "green" | "amber" | "red" | "blue" | "zinc";

/** Table status presentation. Colour is always paired with a text label (never colour alone). */
export const TABLE_STATUS: Record<TableStatus, { label: string; tone: Tone; tile: string; dot: string }> = {
  Available: { label: "Available", tone: "green", tile: "border-emerald-200 bg-emerald-50/60", dot: "bg-emerald-500" },
  Occupied: { label: "Occupied", tone: "amber", tile: "border-amber-300 bg-amber-50", dot: "bg-amber-500" },
  BillPending: { label: "Bill Pending", tone: "red", tile: "border-red-300 bg-red-50", dot: "bg-red-500" },
  BillClosed: { label: "Bill Closed", tone: "blue", tile: "border-sky-300 bg-sky-50", dot: "bg-sky-500" },
  Inactive: { label: "Inactive", tone: "zinc", tile: "border-zinc-200 bg-zinc-100 opacity-70", dot: "bg-zinc-400" },
};

/** Maps a bill to the same vocabulary as the table layout. */
export function billStatusMeta(status: BillStatus, payment: PaymentStatus): { label: string; tone: Tone } {
  switch (status) {
    case "Open":
      return { label: "Open — receiving orders", tone: "amber" };
    case "Finalized":
      return payment === "Paid" ? { label: "Paid — awaiting new session", tone: "blue" } : { label: "Finalized — payment pending", tone: "red" };
    case "Closed":
      return payment === "Paid" ? { label: "Paid", tone: "green" } : { label: "Closed", tone: "zinc" };
    default:
      return { label: "Voided", tone: "zinc" };
  }
}

/** Kitchen progress of an order, for staff screens. */
export const KITCHEN_STATUS: Record<KitchenStatus, { label: string; tone: Tone }> = {
  New: { label: "New — not accepted", tone: "red" },
  Preparing: { label: "In kitchen", tone: "amber" },
  Ready: { label: "Ready to serve", tone: "blue" },
  Taken: { label: "On its way", tone: "blue" },
  Served: { label: "Served", tone: "green" },
};
