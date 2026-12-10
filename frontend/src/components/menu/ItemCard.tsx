"use client";

import { AnimatePresence, motion, type MotionProps } from "framer-motion";
import { money } from "@/lib/format";
import type { ItemLayout } from "@/lib/themes";
import type { PublicMenuItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DietIcon, FoodImage, QuantityStepper, SelectBox } from "./MenuBits";

export interface ItemCardProps {
  item: PublicMenuItem;
  qty: number;
  currency: string;
  layout: ItemLayout;
  categoryIcon: string | null;
  index: number;
  onSetQty: (qty: number) => void;
}

/** Quantity + subtotal row that appears once an item is selected. */
function SelectedControls({ item, qty, currency, onSetQty, className }: Omit<ItemCardProps, "layout" | "categoryIcon" | "index"> & { className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {qty > 0 && (
        <motion.div
          key="controls"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="overflow-hidden"
        >
          <div className={cn("flex items-center justify-between gap-3 pt-3", className)}>
            <QuantityStepper value={qty} onChange={onSetQty} name={item.name} size="sm" />
            <div className="text-right text-sm leading-tight">
              <div className="text-m-muted tabular-nums">
                {qty} × {money(item.price, currency)}
              </div>
              <div className="font-semibold tabular-nums">{money(item.price * qty, currency)}</div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SoldOut({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full bg-m-surface-2 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-m-muted", className)}>
      Currently unavailable
    </span>
  );
}

export function ItemCard(props: ItemCardProps) {
  const { item, qty, layout, index } = props;
  const selected = qty > 0;
  const disabled = !item.isAvailable;

  const entrance: Entrance = {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: Math.min(index, 8) * 0.04 + 0.15, duration: 0.35, ease: "easeOut" as const },
  };

  switch (layout) {
    case "luxe":
      return <LuxeCard {...props} selected={selected} disabled={disabled} entrance={entrance} />;
    case "classic":
      return <ClassicRow {...props} selected={selected} disabled={disabled} entrance={entrance} />;
    case "natural":
      return <NaturalCard {...props} selected={selected} disabled={disabled} entrance={entrance} />;
    case "plain":
      return <PlainRow {...props} selected={selected} disabled={disabled} entrance={entrance} />;
    default:
      return <MinimalCard {...props} selected={selected} disabled={disabled} entrance={entrance} />;
  }
}

type VariantProps = ItemCardProps & {
  selected: boolean;
  disabled: boolean;
  entrance: Entrance;
};

type Entrance = Pick<MotionProps, "initial" | "animate" | "transition">;

function toggle(p: VariantProps) {
  if (p.disabled) return;
  p.onSetQty(p.selected ? 0 : 1);
}

// ---------- Text only, no photos (Plain Paper, Chalkboard) ----------
function PlainRow(p: VariantProps) {
  const { item, currency, selected, disabled } = p;
  return (
    <motion.article {...p.entrance} className={cn("py-3.5", disabled && "opacity-60")}>
      <div className="flex items-start gap-3">
        <SelectBox checked={selected} disabled={disabled} onChange={() => toggle(p)} label={`Select ${item.name}`} className="mt-0.5" />
        <button type="button" onClick={() => toggle(p)} disabled={disabled} className="min-w-0 flex-1 text-left">
          <span className="flex items-baseline gap-2">
            <DietIcon type={item.dietType} className="translate-y-0.5" />
            <span className={cn("menu-heading text-[1.05em] leading-snug", selected && "underline decoration-m-accent decoration-2 underline-offset-4")}>{item.name}</span>
            <span aria-hidden className="mx-1 min-w-4 flex-1 translate-y-[-0.25em] border-b-2 border-dotted border-m-muted/60" />
            <span className="shrink-0 font-bold tabular-nums">{money(item.price, currency)}</span>
          </span>
          {item.description && <span className="mt-1 block text-[0.85em] leading-relaxed text-m-muted">{item.description}</span>}
          {disabled && <SoldOut className="mt-1.5" />}
        </button>
      </div>
      <SelectedControls {...p} className="pl-9" />
    </motion.article>
  );
}

// ---------- Theme 1: Modern Minimal ----------
function MinimalCard(p: VariantProps) {
  const { item, currency, selected, disabled } = p;
  return (
    <motion.article
      {...p.entrance}
      className={cn(
        "relative rounded-m border bg-m-surface p-4 transition-[border-color,box-shadow] duration-200",
        selected ? "border-m-accent shadow-[0_0_0_1px_var(--m-accent)]" : "border-m-border",
        disabled && "opacity-60",
      )}
    >
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <DietIcon type={item.dietType} className="mt-1" />
            <h3 className="menu-heading text-[15px] leading-snug">{item.name}</h3>
          </div>
          {item.description && <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-m-muted">{item.description}</p>}
          <div className="mt-3 flex items-center gap-3">
            <SelectBox checked={selected} disabled={disabled} onChange={() => toggle(p)} label={`Select ${item.name}`} />
            <span className="text-base font-semibold tabular-nums">{money(item.price, currency)}</span>
            {disabled && <SoldOut />}
          </div>
        </div>
        <button type="button" onClick={() => toggle(p)} disabled={disabled} className="shrink-0" aria-hidden tabIndex={-1}>
          <FoodImage src={item.imageUrl} alt={item.name} icon={p.categoryIcon} width={240} className="size-24 rounded-[calc(var(--m-radius)-4px)]" />
        </button>
      </div>
      <SelectedControls {...p} />
    </motion.article>
  );
}

// ---------- Theme 2: Premium Dark ----------
function LuxeCard(p: VariantProps) {
  const { item, currency, selected, disabled } = p;
  return (
    <motion.article
      {...p.entrance}
      className={cn(
        "relative border-b border-m-border px-1 py-5 transition-colors duration-300",
        selected && "bg-m-accent-soft",
        disabled && "opacity-50",
      )}
    >
      <span
        aria-hidden
        className={cn("absolute inset-y-3 left-0 w-[3px] rounded-full bg-m-accent transition-opacity duration-300", selected ? "opacity-100" : "opacity-0")}
      />
      <div className="flex items-start gap-4 pl-3">
        <button type="button" onClick={() => toggle(p)} disabled={disabled} aria-hidden tabIndex={-1} className="shrink-0">
          <FoodImage
            src={item.imageUrl}
            alt={item.name}
            icon={p.categoryIcon}
            width={200}
            className="size-[72px] rounded-full ring-1 ring-m-accent/40 ring-offset-2 ring-offset-[var(--m-page)]"
          />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-3">
            <h3 className="menu-heading min-w-0 text-lg leading-snug text-m-text">{item.name}</h3>
            <span className="h-px flex-1 translate-y-[-4px] bg-gradient-to-r from-m-accent/50 to-transparent" aria-hidden />
            <span className="font-m-heading text-lg tabular-nums text-m-accent">{money(item.price, currency)}</span>
          </div>
          {item.description && <p className="mt-1 text-[13px] italic leading-relaxed text-m-muted">{item.description}</p>}
          <div className="mt-3 flex items-center gap-3">
            <SelectBox checked={selected} disabled={disabled} onChange={() => toggle(p)} label={`Select ${item.name}`} />
            <DietIcon type={item.dietType} />
            <span className="text-[11px] uppercase tracking-[0.2em] text-m-muted">{selected ? "Selected" : disabled ? "Unavailable" : "Add to order"}</span>
          </div>
          <SelectedControls {...p} />
        </div>
      </div>
    </motion.article>
  );
}

// ---------- Theme 3: Classic Restaurant ----------
function ClassicRow(p: VariantProps) {
  const { item, currency, selected, disabled } = p;
  return (
    <motion.article
      {...p.entrance}
      className={cn(
        "relative px-3 py-4 transition-colors duration-200",
        selected && "bg-m-accent-soft outline-1 outline-m-accent/30 [outline-style:double]",
        disabled && "opacity-55",
      )}
    >
      <div className="flex items-start gap-3">
        <SelectBox checked={selected} disabled={disabled} onChange={() => toggle(p)} label={`Select ${item.name}`} className="mt-0.5 size-6" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <DietIcon type={item.dietType} className="translate-y-0.5 self-center" />
            <h3 className="menu-heading text-xl leading-tight">{item.name}</h3>
            <span className="dot-leader" aria-hidden />
            <span className="menu-heading text-xl tabular-nums text-m-accent">{money(item.price, currency)}</span>
          </div>
          {item.description && <p className="mt-1 text-[13px] italic leading-relaxed text-m-muted">{item.description}</p>}
          {disabled && <SoldOut className="mt-2" />}
          <SelectedControls {...p} />
        </div>
      </div>
    </motion.article>
  );
}

// ---------- Rounded photo cards (Coastal Breeze) ----------
function NaturalCard(p: VariantProps) {
  const { item, currency, selected, disabled } = p;
  return (
    <motion.article
      {...p.entrance}
      className={cn(
        "flex flex-col overflow-hidden rounded-m bg-m-surface shadow-[0_8px_24px_-12px_rgb(31_58_43/0.25)] transition-shadow duration-200",
        selected && "shadow-[0_0_0_3px_var(--m-accent),0_8px_24px_-12px_rgb(31_58_43/0.35)]",
        disabled && "opacity-60",
      )}
    >
      <button type="button" onClick={() => toggle(p)} disabled={disabled} className="relative block text-left" aria-hidden tabIndex={-1}>
        <FoodImage src={item.imageUrl} alt={item.name} icon={p.categoryIcon} width={640} className="aspect-[16/10] w-full" />
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-m-accent shadow-sm backdrop-blur tabular-nums">
          {money(item.price, currency)}
        </span>
        {disabled && <SoldOut className="absolute right-3 top-3 bg-white/90" />}
      </button>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start gap-2">
          <DietIcon type={item.dietType} className="mt-1" />
          <h3 className="menu-heading flex-1 text-[17px] leading-snug">{item.name}</h3>
          <SelectBox checked={selected} disabled={disabled} onChange={() => toggle(p)} label={`Select ${item.name}`} className="rounded-full" />
        </div>
        {item.description && <p className="mt-1.5 text-[13px] leading-relaxed text-m-muted">{item.description}</p>}
        <SelectedControls {...p} className="mt-auto" />
      </div>
    </motion.article>
  );
}
