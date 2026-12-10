import type { ThemeKey } from "./types";

/**
 * Themes change presentation only. Colours/fonts/textures live in globals.css under [data-theme="..."],
 * and `layout` picks the item card variant. The menu data and pages are the same for every theme.
 */
export type ItemLayout = "minimal" | "luxe" | "classic" | "natural" | "plain";

export interface MenuTheme {
  key: ThemeKey;
  name: string;
  description: string;
  layout: ItemLayout;
  /** Swatches for the admin theme gallery: [page, surface, text, accent]. */
  swatches: [string, string, string, string];
  fontLabel: string;
  /** Show the category banner image at the top of each page. */
  categoryBanner: boolean;
}

export const THEMES: MenuTheme[] = [
  {
    key: "modern-minimal",
    name: "Modern Minimal",
    description: "Clean white pages, minimal typography, simple product cards and generous spacing.",
    layout: "minimal",
    swatches: ["#ffffff", "#f4f4f5", "#18181b", "#18181b"],
    fontLabel: "Inter",
    categoryBanner: false,
  },
  {
    key: "premium-dark",
    name: "Premium Dark",
    description: "Deep black pages with gold accents and elegant serif headings for a fine-dining feel.",
    layout: "luxe",
    swatches: ["#0e0e10", "#18181b", "#f5f0e6", "#d4af37"],
    fontLabel: "Playfair Display",
    categoryBanner: true,
  },
  {
    key: "classic-restaurant",
    name: "Classic Restaurant",
    description: "Warm cream paper, traditional typography, dotted price leaders and ornamental separators.",
    layout: "classic",
    swatches: ["#fbf6ea", "#f3ead6", "#3b2a1a", "#7b2d26"],
    fontLabel: "Cormorant Garamond",
    categoryBanner: false,
  },
  {
    key: "royal-heritage",
    name: "Royal Heritage",
    description: "Rich maroon pages with saffron-gold accents and ornate serif headings, made for Indian fine dining.",
    layout: "luxe",
    swatches: ["#3d0c18", "#4f1422", "#fbeed5", "#f0b23a"],
    fontLabel: "Cormorant Garamond",
    categoryBanner: true,
  },
  {
    key: "coastal-breeze",
    name: "Coastal Breeze",
    description: "Airy sea blues, soft rounded photo cards and a relaxed beach-café feel.",
    layout: "natural",
    swatches: ["#f3fafc", "#ffffff", "#0f3447", "#0e8fa8"],
    fontLabel: "Nunito",
    categoryBanner: true,
  },
  {
    key: "rustic-cafe",
    name: "Rustic Café",
    description: "Kraft-paper browns and coffee tones with warm serif headings, like a chalk-and-wood café board.",
    layout: "minimal",
    swatches: ["#f1e4cf", "#f8eedc", "#3a2718", "#a4541f"],
    fontLabel: "Lora",
    categoryBanner: true,
  },
  {
    key: "plain-paper",
    name: "Plain Paper",
    description: "Black ink on white paper in typewriter letters. A text-only list with no photos, like a printed bill.",
    layout: "plain",
    swatches: ["#ffffff", "#f2f2f2", "#111111", "#111111"],
    fontLabel: "Typewriter",
    categoryBanner: false,
  },
  {
    key: "chalkboard",
    name: "Chalkboard",
    description: "A plain green board with hand-written chalk letters and a yellow chalk highlight. Text only, no photos.",
    layout: "plain",
    swatches: ["#23402f", "#2b4c39", "#f4f1e6", "#ffd84d"],
    fontLabel: "Patrick Hand",
    categoryBanner: false,
  },
  {
    key: "ocean-block",
    name: "Ocean Block",
    description: "One solid blue from edge to edge with white letters and square corners. Flat colour, nothing else.",
    layout: "minimal",
    swatches: ["#1746a2", "#1f55bd", "#ffffff", "#ffd23f"],
    fontLabel: "Inter",
    categoryBanner: false,
  },
  {
    key: "sunny-poster",
    name: "Sunny Poster",
    description: "A flat yellow poster with heavy black letters and thick black outlines, like a street-food signboard.",
    layout: "minimal",
    swatches: ["#ffd60a", "#ffe45c", "#111111", "#d62828"],
    fontLabel: "Poppins",
    categoryBanner: false,
  },
];

export function getTheme(key: string | null | undefined): MenuTheme {
  return THEMES.find((t) => t.key === key) ?? THEMES[0];
}

export function isThemeKey(key: string | null | undefined): key is ThemeKey {
  return THEMES.some((t) => t.key === key);
}
