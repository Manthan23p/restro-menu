"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import type { DietType } from "@/lib/types";
import { cn, sizedImage } from "@/lib/utils";

/** Indian-style food indicator: green square+dot (veg), brown square+triangle (non-veg), amber (egg). */
export function DietIcon({ type, className }: { type: DietType; className?: string }) {
  if (type === "NotApplicable") return null;
  const color = type === "Veg" ? "#15803d" : type === "NonVeg" ? "#9a3412" : "#d97706";
  const label = type === "Veg" ? "Vegetarian" : type === "NonVeg" ? "Non-vegetarian" : "Contains egg";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] bg-white", className)}
      style={{ borderColor: color }}
    >
      {type === "NonVeg" ? (
        <svg viewBox="0 0 10 10" className="size-2.5" aria-hidden>
          <path d="M5 1.2 9 8.6H1z" fill={color} />
        </svg>
      ) : (
        <span className="size-2 rounded-full" style={{ background: color }} />
      )}
    </span>
  );
}

export function DietLegend({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-m-muted", className)}>
      <span className="inline-flex items-center gap-1.5"><DietIcon type="Veg" /> Veg</span>
      <span className="inline-flex items-center gap-1.5"><DietIcon type="NonVeg" /> Non-veg</span>
      <span className="inline-flex items-center gap-1.5"><DietIcon type="Egg" /> Egg</span>
    </div>
  );
}

/** The item selection checkbox (a real checkbox semantically; styled per theme). */
export function SelectBox({
  checked,
  disabled,
  onChange,
  label,
  className,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      className={cn(
        "relative inline-flex size-7 shrink-0 items-center justify-center rounded-[min(var(--m-radius),8px)] border-2 transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-m-accent",
        checked ? "border-m-accent bg-m-accent text-m-accent-contrast" : "border-m-border bg-m-surface text-transparent hover:border-m-accent",
        disabled && "cursor-not-allowed opacity-40 hover:border-m-border",
        className,
      )}
    >
      <AnimatePresence initial={false}>
        {checked && (
          <motion.span
            key="check"
            initial={{ scale: 0.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.3, opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 30 }}
          >
            <Check className="size-4" strokeWidth={3.5} />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

export function QuantityStepper({
  value,
  onChange,
  max = 50,
  size = "md",
  name,
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  size?: "sm" | "md";
  name: string;
}) {
  const btn = size === "sm" ? "size-8" : "size-9";
  return (
    <div
      className="inline-flex items-center rounded-full border border-m-border bg-m-surface p-0.5 shadow-sm"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={value === 1 ? `Remove ${name}` : `Decrease ${name}`}
        onClick={() => onChange(value - 1)}
        className={cn(btn, "inline-flex items-center justify-center rounded-full text-m-text transition hover:bg-m-accent-soft active:scale-90")}
      >
        {value === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}
      </button>
      <motion.span
        key={value}
        initial={{ y: -6, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="min-w-8 text-center text-sm font-semibold tabular-nums"
        aria-live="polite"
        aria-label={`Quantity ${value}`}
      >
        {value}
      </motion.span>
      <button
        type="button"
        aria-label={`Increase ${name}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={cn(
          btn,
          "inline-flex items-center justify-center rounded-full bg-m-accent text-m-accent-contrast transition active:scale-90 disabled:opacity-40",
        )}
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Food image with a themed placeholder (category emoji) when missing or broken. */
export function FoodImage({
  src,
  alt,
  icon,
  width = 480,
  className,
  imgClassName,
}: {
  src: string | null;
  alt: string;
  icon?: string | null;
  width?: number;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = sizedImage(src, width);
  return (
    <div className={cn("relative overflow-hidden bg-m-surface-2", className)}>
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn("h-full w-full object-cover", imgClassName)}
        />
      ) : (
        <div
          aria-hidden
          className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_25%,var(--m-accent-soft),transparent_70%)]"
        >
          <span className="text-3xl opacity-80 drop-shadow-sm">{icon || "🍽️"}</span>
        </div>
      )}
    </div>
  );
}
