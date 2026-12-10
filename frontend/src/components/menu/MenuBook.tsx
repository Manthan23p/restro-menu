"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "framer-motion";
import { useRef, type ReactNode } from "react";

/**
 * A menu "book": pages hinge on their left edge (the spine).
 * Forward:  the current page lifts and swings over to the left (rotateY 0 → -115°) revealing the next page beneath it.
 * Backward: the previous page swings back in from the left (rotateY -115° → 0) and lands on top.
 * The page beneath rises into place, a shadow deepens across the turning page and a band of light sweeps over it.
 */
// A slow start, a smooth swing and a gentle landing, like a heavy card page being turned by hand.
const EASE = [0.45, 0.05, 0.2, 1] as const;
const DURATION = 1.35;
const TURN = { duration: DURATION, ease: EASE } as const;
const TURNED = -128; // degrees: far enough that the page has left the view

// The page underneath sits slightly back and dimmed, and rises into place as the turning page clears it.
const BENEATH = { rotateY: 0, scale: 0.965, x: 10, zIndex: 1, filter: "brightness(0.74)" };
// The turning page, swung over to the left. It lifts a little off the book while it travels.
const TURNED_AWAY = { rotateY: TURNED, scale: 1.02, x: 0, zIndex: 3, filter: "brightness(1)" };

const pageVariants: Variants = {
  enter: (dir: number) => (dir > 0 ? BENEATH : TURNED_AWAY),
  center: { rotateY: 0, scale: 1, x: 0, zIndex: 2, filter: "brightness(1)", transition: TURN },
  exit: (dir: number) => ({ ...(dir > 0 ? TURNED_AWAY : BENEATH), transition: TURN }),
};

// Shadow across the turning page, deepening towards its free edge as it tilts away from the light.
const shadeVariants: Variants = {
  enter: (dir: number) => ({ opacity: dir > 0 ? 0 : 0.7 }),
  center: { opacity: 0, transition: TURN },
  exit: (dir: number) => ({ opacity: dir > 0 ? 0.7 : 0, transition: TURN }),
};

// A soft band of light that sweeps across the page mid-turn, like a glossy sheet catching the lamp.
const sheenVariants: Variants = {
  enter: (dir: number) => ({ x: dir > 0 ? "-120%" : "120%", opacity: 0 }),
  center: (dir: number) => ({
    x: "-120%",
    opacity: [0, dir > 0 ? 0 : 0.55, 0],
    transition: { duration: DURATION, ease: EASE, times: [0, 0.45, 1] },
  }),
  exit: (dir: number) => ({
    x: dir > 0 ? "120%" : "-120%",
    opacity: [0, dir > 0 ? 0.55 : 0, 0],
    transition: { duration: DURATION, ease: EASE, times: [0, 0.45, 1] },
  }),
};

const fadeVariants: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.25 } },
  exit: { opacity: 0, transition: { duration: 0.2 } },
};

export function MenuBook({
  pageKey,
  direction,
  children,
  onNext,
  onPrev,
}: {
  pageKey: string;
  direction: number;
  children: ReactNode;
  onNext: () => void;
  onPrev: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  return (
    <div
      className="absolute inset-0 [perspective:1800px] [perspective-origin:35%_50%]"
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = { x: t.clientX, y: t.clientY, t: Date.now() };
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.x;
        const dy = t.clientY - start.y;
        // A deliberate horizontal swipe (not a vertical scroll) turns the page.
        if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - start.t < 800) {
          if (dx < 0) onNext();
          else onPrev();
        }
      }}
    >
      <AnimatePresence initial={false} custom={direction}>
        <motion.section
          key={pageKey}
          custom={direction}
          variants={reduceMotion ? fadeVariants : pageVariants}
          initial="enter"
          animate="center"
          exit="exit"
          style={{ transformOrigin: "left center", transformStyle: "preserve-3d", backfaceVisibility: "hidden" }}
          className="menu-page page-spine absolute inset-0 overflow-hidden rounded-r-[calc(var(--m-radius)+6px)] rounded-l-md will-change-transform"
        >
          <div className="thin-scrollbar h-full overflow-y-auto overscroll-contain">{children}</div>
          {!reduceMotion && (
            <motion.div
              aria-hidden
              custom={direction}
              variants={shadeVariants}
              className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-black/5 via-black/25 to-black/65"
            />
          )}
          {!reduceMotion && (
            <motion.div
              aria-hidden
              custom={direction}
              variants={sheenVariants}
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-2/3 bg-gradient-to-r from-transparent via-white/40 to-transparent"
            />
          )}
        </motion.section>
      </AnimatePresence>
    </div>
  );
}
