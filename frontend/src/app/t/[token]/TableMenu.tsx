"use client";

import { useParams } from "next/navigation";
import CustomerMenu from "@/components/menu/CustomerMenu";

export function TableMenu() {
  const { token } = useParams<{ token: string }>();
  // Keyed by token: scanning another table's code starts from a clean slate.
  return <CustomerMenu key={token} tableToken={token} />;
}
