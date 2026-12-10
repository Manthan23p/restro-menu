export function money(amount: number, symbol = "₹", opts: { fixed?: boolean } = {}): string {
  const fixed = opts.fixed ?? false;
  const hasFraction = Math.round(amount * 100) % 100 !== 0;
  const formatted = amount.toLocaleString("en-IN", {
    minimumFractionDigits: fixed || hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

/*
 * Money math for on-screen estimates. Amounts are worked in whole paise and percentages in hundredths of a
 * percent, so the arithmetic is exact integer math and matches the API's decimal rounding (2 places, half away
 * from zero) — e.g. 5% of ₹1,052.10 is ₹52.61 here and on the printed receipt, never ₹52.60.
 */
const toMinor = (amount: number) => Math.round(amount * 100);

/** `percent`% of `amount`, rounded to 2 decimals the same way the API rounds it. */
export function percentOf(amount: number, percent: number): number {
  return Math.round((toMinor(amount) * Math.round(percent * 100)) / 10_000) / 100;
}

/** Exact sum of money amounts (each with at most 2 decimals); pass negatives to subtract. */
export function sumMoney(...amounts: number[]): number {
  return amounts.reduce((total, a) => total + toMinor(a), 0) / 100;
}

/** "1 order", "3 orders", "1 dish", "2 dishes". */
export function count(n: number, singular: string, plural = /(s|sh|ch|x)$/.test(singular) ? `${singular}es` : `${singular}s`): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Compact axis ticks: 950, 1.2K, 25K, 1.5L style is avoided in favour of K/M for clarity. */
export function compactNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${trim(value / 1_000_000)}M`;
  if (Math.abs(value) >= 10_000) return `${trim(value / 1_000)}K`;
  return value.toLocaleString("en-IN");
}

function trim(n: number): string {
  return (Math.round(n * 10) / 10).toString();
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function time(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

/** Just the time for today's timestamps; date and time for anything older (e.g. "07 Dec, 06:20 pm"). */
export function timeOrDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (d.toDateString() === new Date().toDateString()) return time(iso);
  return `${d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}, ${time(iso)}`;
}

export function shortDate(isoDate: string): string {
  // isoDate is a calendar date (yyyy-MM-dd) — format it without time-zone shifting.
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

export function longDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** Local calendar date as yyyy-MM-dd (for <input type="date"> and API filters). */
export function isoDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function tableLabel(n: number): string {
  return `Table ${String(n).padStart(2, "0")}`;
}

export const paymentMethodLabel: Record<string, string> = {
  Cash: "Cash",
  Card: "Card",
  Upi: "UPI",
  Other: "Other",
};
