"use client";

import { ConciergeBell } from "lucide-react";
import { StaffShell } from "@/components/staff/StaffShell";
import { WaiterBoard } from "@/components/staff/WaiterBoard";
import { useSoundSetting } from "@/lib/chime";

/** Waiter screen: one full-size list of food ready to serve, each with a big "Done" button. */
export default function WaiterPage() {
  const [on, toggle] = useSoundSetting("rm_waiter_sound");
  return (
    <StaffShell screen="Waiter" icon={<ConciergeBell className="size-5" />} sound={{ on, toggle }}>
      {() => <WaiterBoard sound={on} />}
    </StaffShell>
  );
}
