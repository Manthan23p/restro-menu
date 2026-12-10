"use client";

import { useSearchParams } from "next/navigation";
import CustomerMenu from "@/components/menu/CustomerMenu";
import { isThemeKey } from "@/lib/themes";

export function PreviewMenu() {
  const theme = useSearchParams().get("theme");
  return <CustomerMenu key={theme} previewTheme={isThemeKey(theme) ? theme : "modern-minimal"} />;
}
