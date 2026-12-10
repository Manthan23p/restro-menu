"use client";

import { ChefHat } from "lucide-react";
import { KitchenBoard } from "@/components/staff/KitchenBoard";
import { StaffShell } from "@/components/staff/StaffShell";
import { useSoundSetting } from "@/lib/chime";

/** Kitchen screen: one full-size list of orders to cook, each with a big "Ready" button. */
export default function KitchenPage() {
  const [on, toggle] = useSoundSetting("rm_kitchen_sound");
  return (
    <StaffShell screen="Kitchen" icon={<ChefHat className="size-5" />} sound={{ on, toggle }}>
      {() => <KitchenBoard sound={on} />}
    </StaffShell>
  );
}
