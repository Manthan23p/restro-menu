"use client";

import { ArrowDownToLine, LayoutGrid, Minus, Move, PencilRuler, Plus, RotateCw, Save, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { api, errorMessage } from "@/lib/api";
import { money, tableLabel } from "@/lib/format";
import { TABLE_STATUS } from "@/lib/status";
import type { RestaurantTable } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, Card, EmptyState, useToast } from "./ui";

/**
 * The restaurant floor. Positions are in quarter-blocks ("units"): a 4-seat table is one block (4 units) wide, so
 * tables can sit a quarter of a table apart. The floor is 16 × 10 blocks.
 */
const COLS = 64;
const ROWS = 40;

interface Place {
  x: number;
  y: number;
  rotated: boolean;
}
interface Item {
  place: Place | null;
  seats: number | null;
}
type Draft = Record<number, Item>;

/** Table size from its seats: 2 seats ¾ block, 4 seats 1 block, 6 seats 1½, 8 seats 2, 10 seats 2½, more 3 blocks. */
function footprint(seats: number | null, rotated: boolean): { w: number; h: number } {
  const n = seats ?? 4;
  const long = n <= 2 ? 3 : n <= 4 ? 4 : n <= 6 ? 6 : n <= 8 ? 8 : n <= 10 ? 10 : 12;
  const short = n <= 2 ? 3 : 4;
  return rotated ? { w: short, h: long } : { w: long, h: short };
}

function fits(draft: Draft, id: number, place: Place, seats: number | null): boolean {
  const a = footprint(seats, place.rotated);
  if (place.x < 0 || place.y < 0 || place.x + a.w > COLS || place.y + a.h > ROWS) return false;
  return Object.entries(draft).every(([otherId, other]) => {
    if (Number(otherId) === id || !other.place) return true;
    const b = footprint(other.seats, other.place.rotated);
    return place.x + a.w <= other.place.x || other.place.x + b.w <= place.x || place.y + a.h <= other.place.y || other.place.y + b.h <= place.y;
  });
}

function toDraft(tables: RestaurantTable[]): Draft {
  return Object.fromEntries(tables.map((t) => [t.id, { place: t.layout ? { ...t.layout } : null, seats: t.seats }]));
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** One table drawn from above: the table top with its chairs along the two long sides. */
function TableShape({
  u,
  seats,
  rotated,
  number,
  caption,
  tile,
  className,
}: {
  /** Pixels per unit. */
  u: number;
  seats: number | null;
  rotated: boolean;
  number: number;
  caption?: string;
  /** Status colours (border + background) of the table top. */
  tile: string;
  className?: string;
}) {
  const { w, h } = footprint(seats, rotated);
  const n = Math.min(seats ?? 4, 14);
  const sides = [Math.ceil(n / 2), Math.floor(n / 2)];
  const strip = u * 0.75;
  const chair = (key: number) => (
    <span
      key={key}
      className="rounded-[3px] border border-zinc-400/70 bg-zinc-300"
      style={rotated ? { width: strip * 0.62, height: Math.min(u * 1.25, 22) } : { height: strip * 0.62, width: Math.min(u * 1.25, 22) }}
    />
  );
  const chairs = (count: number, side: number) => (
    <span className={cn("flex shrink-0 items-center justify-around", rotated ? "flex-col" : "flex-row")} style={rotated ? { width: strip } : { height: strip }}>
      {Array.from({ length: count }, (_, i) => chair(side * 20 + i))}
    </span>
  );
  // The text is sized from the room the table top really has (its box minus chairs, padding and border), so a small
  // two-seater shows a smaller number and caption instead of clipping them.
  const pad = u * 0.12;
  const topW = w * u - 2 * pad - (rotated ? 2 * strip : 0) - 8;
  const topH = h * u - 2 * pad - (rotated ? 0 : 2 * strip) - 6;
  const label = String(number).padStart(2, "0");
  const fitWidth = (text: string, perChar: number) => topW / (text.length * perChar);
  const captionSize = caption ? Math.min(11, topH * 0.3, fitWidth(caption, 0.58)) : 0;
  const showCaption = captionSize >= 7;
  const numberSize = Math.max(8, Math.min(24, topH * (showCaption ? 0.5 : 0.72), fitWidth(label, 0.64)));
  return (
    <span className={cn("flex select-none", rotated ? "flex-row" : "flex-col", className)} style={{ width: w * u, height: h * u, padding: pad }}>
      {chairs(sides[0], 0)}
      <span className={cn("flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden rounded-lg border-2 shadow-sm", tile)}>
        <span className="font-bold tabular-nums leading-none text-zinc-900" style={{ fontSize: numberSize }}>
          {label}
        </span>
        {showCaption && (
          <span className="whitespace-nowrap tabular-nums leading-none text-zinc-600" style={{ fontSize: captionSize, marginTop: Math.min(2, topH * 0.05) }}>
            {caption}
          </span>
        )}
      </span>
      {chairs(sides[1], 1)}
    </span>
  );
}

export function FloorPlan({
  tables,
  currency,
  onSelect,
  onSaved,
}: {
  tables: RestaurantTable[];
  currency: string;
  /** A table was clicked on the saved floor plan. */
  onSelect: (table: RestaurantTable) => void;
  /** The floor plan was saved: reload the tables. */
  onSaved: () => Promise<void> | void;
}) {
  const [arranging, setArranging] = useState(false);
  return arranging ? (
    <Arrange tables={tables} onClose={() => setArranging(false)} onSaved={onSaved} />
  ) : (
    <FloorView tables={tables} currency={currency} onSelect={onSelect} onArrange={() => setArranging(true)} />
  );
}

// ---------------------------------------------------------------- saved floor plan (live status)

function FloorView({
  tables,
  currency,
  onSelect,
  onArrange,
}: {
  tables: RestaurantTable[];
  currency: string;
  onSelect: (table: RestaurantTable) => void;
  onArrange: () => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const placed = tables.filter((t) => t.layout);
  const loose = tables.filter((t) => !t.layout);

  if (placed.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<PencilRuler className="size-10" />}
          title="Draw your restaurant floor"
          description="Drag each table to where it really stands. Bigger tables are drawn bigger, and you can leave any gap you like between them."
          action={<Button icon={<Move className="size-4" />} onClick={onArrange}>Arrange tables</Button>}
        />
      </Card>
    );
  }

  // Show only the part of the floor that is used, as large as the page allows.
  const PAD = 2;
  const boxes = placed.map((t) => ({ t, ...t.layout!, ...footprint(t.seats, t.layout!.rotated) }));
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const cols = Math.max(...boxes.map((b) => b.x + b.w)) - minX + PAD * 2;
  const rows = Math.max(...boxes.map((b) => b.y + b.h)) - minY + PAD * 2;
  const u = width ? Math.min(width / cols, 30) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-500">Your floor, live. Click a table for its bill, QR code and options.</p>
        <Button variant="secondary" icon={<Move className="size-4" />} onClick={onArrange}>
          Arrange tables
        </Button>
      </div>
      <div ref={ref} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div className="floor-surface">
          {u > 0 && (
            <div className="relative mx-auto" style={{ width: cols * u, height: rows * u }}>
              {boxes.map(({ t, x, y }) => {
                const meta = TABLE_STATUS[t.status];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelect(t)}
                    title={`${tableLabel(t.tableNumber)} · ${meta.label}${t.activeBill ? ` · ${money(t.activeBill.grandTotal, currency)}` : ""}`}
                    className="absolute rounded-xl transition hover:z-10 hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-orange-500"
                    style={{ left: (x - minX + PAD) * u, top: (y - minY + PAD) * u }}
                  >
                    <TableShape
                      u={u}
                      seats={t.seats}
                      rotated={t.layout!.rotated}
                      number={t.tableNumber}
                      caption={t.activeBill ? money(t.activeBill.grandTotal, currency) : t.name ?? undefined}
                      tile={meta.tile}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {loose.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <span>Not on the floor yet:</span>
          {loose.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t)}
              className={cn("rounded-lg border-2 px-2.5 py-1 text-sm font-semibold tabular-nums text-zinc-900", TABLE_STATUS[t.status].tile)}
            >
              {String(t.tableNumber).padStart(2, "0")}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- arranging (drag and drop)

interface Drag {
  id: number;
  /** Where inside the table the pointer grabbed it, in pixels. */
  offX: number;
  offY: number;
  /** Pointer position on screen. */
  cx: number;
  cy: number;
  /** Snapped position on the floor under the pointer; null while the pointer is off the floor. */
  target: { x: number; y: number } | null;
  valid: boolean;
}

const EMPTY_TILE = "border-zinc-300 bg-white";

function Arrange({ tables, onClose, onSaved }: { tables: RestaurantTable[]; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const toast = useToast();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [draft, setDraft] = useState<Draft>(() => toDraft(tables));
  const [original] = useState<Draft>(() => toDraft(tables));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [saving, setSaving] = useState(false);

  // Latest values for the window-level pointer handlers.
  const live = useRef({ draft, drag });
  useEffect(() => {
    live.current = { draft, drag };
  });

  const u = width / COLS;
  const item = (id: number): Item => draft[id] ?? { place: null, seats: tables.find((t) => t.id === id)?.seats ?? null };
  const sorted = [...tables].sort((a, b) => a.tableNumber - b.tableNumber);
  const onFloor = sorted.filter((t) => item(t.id).place);
  const inTray = sorted.filter((t) => !item(t.id).place);
  const selected = selectedId !== null ? (tables.find((t) => t.id === selectedId) ?? null) : null;
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);

  function update(id: number, next: Item) {
    setDraft((d) => ({ ...d, [id]: next }));
  }

  function startDrag(e: ReactPointerEvent<HTMLElement>, id: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    ref.current?.focus({ preventScroll: true });
    const box = e.currentTarget.getBoundingClientRect();
    const grab = { offX: e.clientX - box.left, offY: e.clientY - box.top };
    const started = { x: e.clientX, y: e.clientY };
    let moved = false;
    setSelectedId(id);

    const locate = (cx: number, cy: number): Drag => {
      const floor = ref.current!.getBoundingClientRect();
      const unit = floor.width / COLS;
      const current = live.current.draft[id];
      const size = footprint(current.seats, current.place?.rotated ?? false);
      const inside = cx >= floor.left && cx <= floor.right && cy >= floor.top && cy <= floor.bottom;
      const target = inside
        ? {
            x: Math.max(0, Math.min(COLS - size.w, Math.round((cx - grab.offX - floor.left) / unit))),
            y: Math.max(0, Math.min(ROWS - size.h, Math.round((cy - grab.offY - floor.top) / unit))),
          }
        : null;
      const valid = !!target && fits(live.current.draft, id, { ...target, rotated: current.place?.rotated ?? false }, current.seats);
      return { id, ...grab, cx, cy, target, valid };
    };

    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - started.x, ev.clientY - started.y) < 4) return; // a click, not a drag
      moved = true;
      const next = locate(ev.clientX, ev.clientY);
      live.current.drag = next;
      setDrag(next);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      const end = live.current.drag;
      setDrag(null);
      if (!moved || !end) return;
      const current = live.current.draft[id];
      if (end.target && end.valid) update(id, { ...current, place: { ...end.target, rotated: current.place?.rotated ?? false } });
      else if (!end.target && current.place) update(id, { ...current, place: null }); // dragged off the floor
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function tryChange(id: number, next: Item, sorry: string) {
    if (next.place && !fits(draft, id, next.place, next.seats)) {
      toast.error(sorry);
      return;
    }
    update(id, next);
  }

  function rotate(id: number) {
    const it = item(id);
    if (it.place) tryChange(id, { ...it, place: { ...it.place, rotated: !it.place.rotated } }, "No room to turn the table here. Move it first.");
  }

  function setSeats(id: number, seats: number) {
    const it = item(id);
    tryChange(id, { ...it, seats: Math.max(1, Math.min(100, seats)) }, "A bigger table doesn't fit here. Move it first.");
  }

  function nudge(id: number, dx: number, dy: number) {
    const it = item(id);
    if (!it.place) return;
    const place = { ...it.place, x: it.place.x + dx, y: it.place.y + dy };
    if (fits(draft, id, place, it.seats)) update(id, { ...it, place });
  }

  function onKeyDown(e: ReactKeyboardEvent) {
    if (selectedId === null) return;
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (step[e.key]) {
      e.preventDefault();
      nudge(selectedId, ...step[e.key]);
    } else if (e.key === "r" || e.key === "R") rotate(selectedId);
    else if (e.key === "Delete" || e.key === "Backspace") update(selectedId, { ...item(selectedId), place: null });
  }

  /** Puts every table on the floor in tidy rows, in number order, half a block apart. */
  function autoArrange() {
    const next: Draft = {};
    let x = 2;
    let y = 2;
    for (const t of sorted) {
      const seats = item(t.id).seats;
      const { w } = footprint(seats, false);
      if (x + w > COLS - 2) {
        x = 2;
        y += 7;
      }
      next[t.id] = y + 4 <= ROWS ? { seats, place: { x, y, rotated: false } } : { seats, place: null };
      x += w + 2;
    }
    setDraft(next);
  }

  async function save() {
    setSaving(true);
    try {
      await api.put("/api/admin/tables/layout", {
        tables: tables.flatMap((t) => {
          const it = item(t.id);
          return it.place ? [{ id: t.id, ...it.place, seats: it.seats ?? undefined }] : [];
        }),
      });
      await onSaved();
      toast.success("Floor plan saved");
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const dragged = drag ? item(drag.id) : null;
  const draggedSize = dragged ? footprint(dragged.seats, dragged.place?.rotated ?? false) : null;
  const draggedTable = drag ? tables.find((t) => t.id === drag.id) : null;
  const selectedItem = selected ? item(selected.id) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white p-2.5 shadow-sm">
        {selected && selectedItem?.place ? (
          <>
            <span className="px-1.5 text-sm font-semibold">{tableLabel(selected.tableNumber)}</span>
            <span className="inline-flex items-center rounded-lg border border-zinc-300">
              <button type="button" className="inline-flex size-9 items-center justify-center hover:bg-zinc-100 disabled:opacity-40" onClick={() => setSeats(selected.id, (selectedItem.seats ?? 4) - 1)} disabled={(selectedItem.seats ?? 4) <= 1} aria-label="Fewer seats">
                <Minus className="size-4" />
              </button>
              <span className="min-w-16 text-center text-sm tabular-nums">{selectedItem.seats ?? 4} seats</span>
              <button type="button" className="inline-flex size-9 items-center justify-center hover:bg-zinc-100" onClick={() => setSeats(selected.id, (selectedItem.seats ?? 4) + 1)} aria-label="More seats">
                <Plus className="size-4" />
              </button>
            </span>
            <Button size="sm" variant="secondary" icon={<RotateCw className="size-4" />} onClick={() => rotate(selected.id)}>
              Turn
            </Button>
            <Button size="sm" variant="ghost" icon={<ArrowDownToLine className="size-4" />} onClick={() => update(selected.id, { ...selectedItem, place: null })}>
              Take off floor
            </Button>
          </>
        ) : (
          <span className="px-1.5 text-sm text-zinc-500">Drag tables onto the floor. Click one to change its seats or turn it; arrow keys move it a small step.</span>
        )}
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" icon={<LayoutGrid className="size-4" />} onClick={autoArrange}>
            Tidy rows
          </Button>
          <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setDraft((d) => Object.fromEntries(Object.entries(d).map(([id, it]) => [id, { ...it, place: null }])))} disabled={onFloor.length === 0}>
            Clear floor
          </Button>
          <Button size="sm" variant="secondary" icon={<X className="size-4" />} onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" icon={<Save className="size-4" />} onClick={() => void save()} loading={saving} disabled={!dirty}>
            Save floor plan
          </Button>
        </span>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
        <div
          ref={ref}
          tabIndex={0}
          onKeyDown={onKeyDown}
          onPointerDown={(e) => e.target === e.currentTarget && setSelectedId(null)}
          className="floor-surface floor-grid relative min-w-[680px] outline-none"
          style={{ aspectRatio: `${COLS} / ${ROWS}`, backgroundSize: `${u * 4}px ${u * 4}px` }}
          aria-label="Restaurant floor"
        >
          {u > 0 &&
            onFloor.map((t) => {
              const it = item(t.id);
              const place = it.place!;
              const isDragged = drag?.id === t.id;
              return (
                <span
                  key={t.id}
                  onPointerDown={(e) => startDrag(e, t.id)}
                  className={cn(
                    "absolute cursor-grab touch-none rounded-xl",
                    selectedId === t.id && "z-10 outline-2 outline-offset-1 outline-orange-500",
                    isDragged && "opacity-25",
                  )}
                  style={{ left: place.x * u, top: place.y * u }}
                >
                  <TableShape u={u} seats={it.seats} rotated={place.rotated} number={t.tableNumber} caption={place.rotated ? String(it.seats ?? 4) : `${it.seats ?? 4} seats`} tile={EMPTY_TILE} />
                </span>
              );
            })}

          {/* Where the dragged table will land */}
          {drag?.target && draggedSize && (
            <span
              className={cn("pointer-events-none absolute rounded-xl border-2 border-dashed", drag.valid ? "border-emerald-500 bg-emerald-500/10" : "border-red-500 bg-red-500/10")}
              style={{ left: drag.target.x * u, top: drag.target.y * u, width: draggedSize.w * u, height: draggedSize.h * u }}
            />
          )}
          {u > 0 && onFloor.length === 0 && !drag && (
            <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-zinc-400">Drag a table from below and drop it here</p>
          )}
        </div>
      </div>

      <div className={cn("rounded-xl border-2 border-dashed p-3 transition", drag && !drag.target ? "border-orange-400 bg-orange-50" : "border-zinc-300 bg-white")}>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-400">
          {inTray.length > 0 ? `Tables to place (${inTray.length})` : "All tables are on the floor"} · drop a table here to take it off the floor
        </p>
        <div className="flex min-h-12 flex-wrap items-end gap-2">
          {inTray.map((t) => (
            <span key={t.id} onPointerDown={(e) => startDrag(e, t.id)} className={cn("cursor-grab touch-none rounded-xl", drag?.id === t.id && "opacity-25")}>
              <TableShape u={Math.max(u, 13)} seats={item(t.id).seats} rotated={false} number={t.tableNumber} tile={EMPTY_TILE} />
            </span>
          ))}
        </div>
      </div>

      {/* The table under the pointer while dragging */}
      {drag && dragged && draggedTable && (
        <span className="pointer-events-none fixed z-50 drop-shadow-xl" style={{ left: drag.cx - drag.offX, top: drag.cy - drag.offY }}>
          <TableShape u={Math.max(u, 13)} seats={dragged.seats} rotated={dragged.place?.rotated ?? false} number={draggedTable.tableNumber} tile="border-orange-400 bg-orange-50" />
        </span>
      )}
    </div>
  );
}
