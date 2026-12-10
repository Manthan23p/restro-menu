"use client";

import { motion } from "framer-motion";
import { BookOpen, ChevronRight, MapPin, Phone } from "lucide-react";
import { count } from "@/lib/format";
import type { CartQuantities } from "@/lib/cart";
import type { MenuTheme } from "@/lib/themes";
import type { PublicMenuCategory, RestaurantInfo } from "@/lib/types";
import { cn, sizedImage } from "@/lib/utils";
import { ItemCard } from "./ItemCard";
import { DietLegend } from "./MenuBits";

function Ornament({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-3 text-m-accent", className)} aria-hidden>
      <span className="h-px w-12 bg-current opacity-40" />
      <span className="text-sm">❦</span>
      <span className="h-px w-12 bg-current opacity-40" />
    </div>
  );
}

export function CoverPage({
  restaurant,
  categories,
  theme,
  onOpen,
  onJump,
}: {
  restaurant: RestaurantInfo;
  categories: PublicMenuCategory[];
  theme: MenuTheme;
  onOpen: () => void;
  onJump: (pageIndex: number) => void;
}) {
  const classic = theme.layout === "classic";
  return (
    <div className={cn("flex min-h-full flex-col items-center px-6 py-10 text-center sm:px-12", classic && "m-3 border-4 border-double border-m-border")}>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, duration: 0.6 }} className="flex flex-col items-center">
        {restaurant.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={sizedImage(restaurant.logoUrl, 240) ?? undefined} alt="" className="mb-5 size-24 rounded-full object-cover shadow-lg ring-4 ring-m-surface" />
        ) : (
          <div className="mb-5 flex size-20 items-center justify-center rounded-full bg-m-accent text-3xl text-m-accent-contrast shadow-lg">
            {restaurant.name.trim().charAt(0).toUpperCase()}
          </div>
        )}
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-m-muted">Welcome to</p>
        <h1 className="menu-heading mt-2 text-4xl leading-tight sm:text-5xl">{restaurant.name}</h1>
        {restaurant.tagline && <p className="mt-3 max-w-md text-[15px] italic text-m-muted">{restaurant.tagline}</p>}
        <Ornament className="mt-6" />
        <button
          type="button"
          onClick={onOpen}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-m-accent px-6 py-3 text-sm font-semibold text-m-accent-contrast shadow-lg transition active:scale-95"
        >
          <BookOpen className="size-4" /> Open the menu
        </button>
      </motion.div>

      <motion.nav
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.45, duration: 0.6 }}
        className="mt-10 w-full max-w-md text-left"
        aria-label="Menu contents"
      >
        <h2 className="menu-heading mb-3 text-center text-sm uppercase tracking-[0.25em] text-m-muted">Contents</h2>
        <ol className="divide-y divide-m-border/70 overflow-hidden rounded-m border border-m-border bg-m-surface/70">
          {categories.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onJump(i + 1)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-m-accent-soft"
              >
                <span className="text-xl" aria-hidden>{c.icon || "🍽️"}</span>
                <span className="menu-heading flex-1 text-[15px]">{c.name}</span>
                <span className="text-xs text-m-muted">{count(c.items.length, "dish")}</span>
                <span className="w-6 text-right text-xs tabular-nums text-m-muted">{i + 2}</span>
                <ChevronRight className="size-4 text-m-muted" />
              </button>
            </li>
          ))}
        </ol>
        <DietLegend className="mt-4 justify-center" />
      </motion.nav>

      <div className="mt-auto pt-10 text-xs leading-relaxed text-m-muted">
        {restaurant.address && (
          <p className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" /> {restaurant.address}</p>
        )}
        {restaurant.phone && (
          <p className="mt-1 inline-flex items-center gap-1.5 sm:ml-4"><Phone className="size-3.5" /> {restaurant.phone}</p>
        )}
        <p className="mt-3 opacity-80">Swipe or use the arrows to turn pages · Prices exclusive of taxes</p>
      </div>
    </div>
  );
}

export function CategoryPage({
  category,
  pageNumber,
  theme,
  currency,
  cart,
  onSetQty,
}: {
  category: PublicMenuCategory;
  pageNumber: number;
  theme: MenuTheme;
  currency: string;
  cart: CartQuantities;
  onSetQty: (id: number, qty: number) => void;
}) {
  const layout = theme.layout;
  const grid = layout === "natural";
  const classic = layout === "classic";
  const selectedCount = category.items.filter((i) => (cart[i.id] ?? 0) > 0).length;

  return (
    <div className={cn("min-h-full pb-6", classic && "m-3 border-4 border-double border-m-border pb-4")}>
      {theme.categoryBanner && category.imageUrl && (
        <div className="relative h-40 overflow-hidden sm:h-52">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={sizedImage(category.imageUrl, 1000) ?? undefined} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--m-page)] via-[color-mix(in_oklab,var(--m-page)_35%,transparent)] to-transparent" />
        </div>
      )}

      <header
        className={cn(
          "relative px-5 pt-7 sm:px-8",
          theme.categoryBanner && category.imageUrl && "-mt-16",
          (classic || layout === "luxe") && "text-center",
        )}
      >
        {classic ? <Ornament className="mb-2" /> : (
          <span className="text-3xl drop-shadow-sm" aria-hidden>{category.icon || "🍽️"}</span>
        )}
        <h2 className={cn("menu-heading leading-tight", classic ? "text-4xl" : "text-3xl")}>
          {category.name}
        </h2>
        {category.description && (
          <p className={cn("mt-2 text-sm leading-relaxed text-m-muted", (classic || layout === "luxe") && "mx-auto max-w-md italic")}>
            {category.description}
          </p>
        )}
        <p className="mt-2 text-xs text-m-muted">
          {count(category.items.length, "dish")} · sorted by price
          {selectedCount > 0 && <span className="font-semibold text-m-accent"> · {selectedCount} selected</span>}
        </p>
        {layout === "luxe" && <div className="mx-auto mt-4 h-px w-24 bg-gradient-to-r from-transparent via-m-accent to-transparent" />}
        {classic && <Ornament className="mt-3" />}
      </header>

      <div
        className={cn(
          "mt-5 px-4 sm:px-7",
          grid ? "grid gap-4 sm:grid-cols-2" : classic ? "divide-y divide-dashed divide-m-border" : layout === "plain" ? "divide-y divide-m-border/50" : layout === "luxe" ? "" : "flex flex-col gap-3",
        )}
      >
        {category.items.map((item, index) => (
          <ItemCard
            key={item.id}
            item={item}
            index={index}
            qty={cart[item.id] ?? 0}
            currency={currency}
            layout={layout}
            categoryIcon={category.icon}
            onSetQty={(q) => onSetQty(item.id, q)}
          />
        ))}
      </div>

      <p className="mt-8 text-center text-xs tracking-[0.3em] text-m-muted" aria-hidden>
        — {pageNumber} —
      </p>
    </div>
  );
}
