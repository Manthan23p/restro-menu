"use client";

import { useMemo, useState } from "react";
import { compactNumber } from "@/lib/format";

/**
 * Single-series column chart (one hue, no legend — the card title names the series).
 * Marks follow the dataviz spec: ≤24px columns, 4px rounded data-end, square baseline,
 * 1px solid recessive gridlines, clean compact ticks, per-column hover tooltip with a hit
 * target wider than the mark. The page always pairs it with a table view of the same numbers.
 */
export interface BarDatum {
  key: string;
  label: string; // x-axis label
  value: number;
  tooltip: string[]; // lines shown on hover
}

const SERIES = "#257de0"; // categorical slot 1 (validated reference palette)
const HEIGHT = 220;
const PAD = { top: 12, right: 8, bottom: 28, left: 48 };

function niceMax(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const rough = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  return { top: Math.ceil(max / step) * step, step };
}

export function BarChart({ data, valueFormatter, ariaLabel }: { data: BarDatum[]; valueFormatter: (v: number) => string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [width, setWidth] = useState(640);

  const { top, step } = useMemo(() => niceMax(Math.max(0, ...data.map((d) => d.value))), [data]);
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let v = 0; v <= top + step / 2; v += step) out.push(v);
    return out;
  }, [top, step]);

  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, data.length);
  const barW = Math.max(2, Math.min(24, band - 2)); // cap at 24px, keep ≥2px surface gap
  const y = (v: number) => PAD.top + plotH - (top === 0 ? 0 : (v / top) * plotH);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44))));

  return (
    <div
      className="relative w-full"
      ref={(el) => {
        if (!el) return;
        const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
        ro.observe(el);
        return () => ro.disconnect();
      }}
    >
      <svg width={width} height={HEIGHT} role="img" aria-label={ariaLabel} className="block overflow-visible">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="#e7e7ea" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-zinc-500 text-[11px] tabular-nums">
              {compactNumber(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = PAD.left + band * i + band / 2;
          const h = Math.max(0, y(0) - y(d.value));
          const r = Math.min(4, h, barW / 2);
          const x0 = cx - barW / 2;
          const yTop = y(d.value);
          // Rounded top corners only; square at the baseline.
          const path =
            h <= 0
              ? ""
              : `M${x0},${y(0)} V${yTop + r} Q${x0},${yTop} ${x0 + r},${yTop} H${x0 + barW - r} Q${x0 + barW},${yTop} ${x0 + barW},${yTop + r} V${y(0)} Z`;
          return (
            <g key={d.key}>
              {path && <path d={path} fill={SERIES} opacity={hover === null || hover === i ? 1 : 0.55} />}
              {i % labelEvery === 0 && (
                <text x={cx} y={HEIGHT - 8} textAnchor="middle" className="fill-zinc-500 text-[11px]">
                  {d.label}
                </text>
              )}
              {/* Hit target: the whole band, taller than the mark */}
              <rect
                x={PAD.left + band * i}
                y={PAD.top}
                width={band}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={0}
                aria-label={`${d.label}: ${valueFormatter(d.value)}`}
              />
            </g>
          );
        })}
        <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="#d4d4d8" strokeWidth={1} />
      </svg>
      {hover !== null && data[hover] && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-zinc-900 px-3 py-2 text-xs text-white shadow-lg"
          style={{
            left: Math.min(Math.max(PAD.left + band * hover + band / 2, 70), width - 70),
            top: Math.max(y(data[hover].value) - 8, 40),
          }}
        >
          <div className="font-semibold">{data[hover].tooltip[0]}</div>
          {data[hover].tooltip.slice(1).map((line) => (
            <div key={line} className="text-zinc-300">
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Horizontal magnitude bars for ranked lists (e.g. most-ordered items). Label + value are text, the bar is the mark. */
export function RankBars({ rows }: { rows: { key: string; label: string; value: number; display: string; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-medium text-zinc-800">{r.label}</span>
            <span className="shrink-0 tabular-nums text-zinc-600">
              {r.display}
              {r.sub && <span className="ml-2 text-xs text-zinc-400">{r.sub}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: SERIES }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
