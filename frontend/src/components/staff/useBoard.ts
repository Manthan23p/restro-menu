"use client";

import { useEffect, useRef, useState } from "react";
import { beep } from "@/lib/chime";
import { useApi } from "@/lib/hooks";
import type { KitchenOrder } from "@/lib/types";

const POLL_MS = 3_000;

/**
 * Shared engine of the kitchen and waiter screens: polls the queue every few seconds, chimes when an order the
 * screen has never shown before arrives, and keeps a clock for "waiting for N min" without reading it during render.
 */
export function useBoard(path: string, sound: boolean) {
  const queue = useApi<KitchenOrder[]>(path, { pollMs: POLL_MS });
  const seen = useRef<Set<number> | null>(null);
  const [now, setNow] = useState(() => (typeof window === "undefined" ? 0 : Date.now()));

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!queue.data) return;
    const known = seen.current;
    if (known === null) {
      seen.current = new Set(queue.data.map((o) => o.id)); // first load: what is already there is not "new"
      return;
    }
    const fresh = queue.data.filter((o) => !known.has(o.id));
    for (const o of fresh) known.add(o.id);
    if (fresh.length > 0 && sound) beep();
  }, [queue.data, sound]);

  return { ...queue, now };
}
