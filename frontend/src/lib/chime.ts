"use client";

import { useCallback, useState } from "react";
import { storage } from "./utils";

/** A struck bell is a set of non-harmonic partials that ring out at different rates: [frequency ratio, loudness, ring time]. */
const BELL_PARTIALS: [number, number, number][] = [
  [0.5, 0.5, 1.0], // hum
  [1.0, 1.0, 0.85], // strike note
  [1.2, 0.5, 0.65], // minor third, the "bell" colour
  [1.5, 0.35, 0.5],
  [2.0, 0.45, 0.4],
  [2.76, 0.25, 0.28],
  [4.07, 0.15, 0.18], // bright metallic edge of the hit
];

/**
 * New-order bell: a loud, full "ding-dong" (two strikes of a service bell, about 2.5 seconds) that carries across
 * a busy kitchen. Silently ignored if the browser blocks audio.
 */
export function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    // Before the first tap the browser keeps audio blocked: resume() then fails once the context is closed below.
    ctx.resume().catch(() => {});

    // A compressor lets the bell play loud without crackling when partials add up.
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -14;
    out.ratio.value = 6;
    out.connect(ctx.destination);

    const strike = (note: number, at: number, ring: number) => {
      const t0 = ctx.currentTime + at;
      for (const [ratio, level, life] of BELL_PARTIALS) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = note * ratio;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.5 * level, t0 + 0.006); // hard, fast hit
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + ring * life); // long ring-out
        osc.connect(gain).connect(out);
        osc.start(t0);
        osc.stop(t0 + ring * life + 0.05);
      }
    };
    strike(784, 0, 1.8); // ding (G5)
    strike(622, 0.55, 2.2); // dong (E♭5), lower and longer
    setTimeout(() => ctx.close().catch(() => {}), 3200);
  } catch {
    /* ignore */
  }
}

/** A per-screen on/off sound preference remembered on this device. */
export function useSoundSetting(key: string) {
  const [on, setOn] = useState<boolean>(() => (typeof window === "undefined" ? true : storage.get(key, true)));
  const toggle = useCallback(() => {
    setOn((prev) => {
      storage.set(key, !prev);
      return !prev;
    });
  }, [key]);
  return [on, toggle] as const;
}
