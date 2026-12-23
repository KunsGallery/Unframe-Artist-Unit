"use client";

// Floor plan with booths drawn on top. Viewers tap a booth; the committee
// adds booths by tapping the plan and drags them into place.
import { useRef, useState } from "react";
import { clampPercent, newLocalId, type BoothSpot, type FloorPlan } from "./model";

export type BoothLabel = { title: string; subtitle?: string };

type Props = {
  plan: FloorPlan;
  booths: BoothSpot[];
  labels?: Record<string, BoothLabel>; // by booth number, lower-case
  highlight?: string; // booth number
  dim?: (spot: BoothSpot) => boolean;
  onSelect?: (spot: BoothSpot) => void;
  editable?: boolean;
  addMode?: boolean;
  selectedId?: string;
  onChange?: (booths: BoothSpot[]) => void;
  ariaLabel: string;
};

export const boothKey = (number: string) => number.trim().toLowerCase();

export function BoothMap({ plan, booths, labels = {}, highlight, dim, onSelect, editable, addMode, selectedId, onChange, ariaLabel }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const [, force] = useState(0);
  const point = (event: { clientX: number; clientY: number }) => {
    const rect = box.current!.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * 100, y: ((event.clientY - rect.top) / rect.height) * 100 };
  };
  const nextNumber = () => {
    const numbers = booths.map(item => Number(item.number.replace(/\D/g, ""))).filter(Number.isFinite);
    return String((numbers.length ? Math.max(...numbers) : 0) + 1);
  };

  return <div
    ref={box}
    className={`fair-map${editable ? " is-editable" : ""}${addMode ? " is-adding" : ""}`}
    style={{ paddingTop: `${Math.min(2, Math.max(0.2, plan.aspect)) * 100}%`, backgroundImage: plan.imageUrl ? `url("${plan.imageUrl.replace(/"/g, "")}")` : undefined }}
    role="group"
    aria-label={ariaLabel}
    onPointerDown={event => {
      if (!editable || !addMode || event.target !== box.current) return;
      const p = point(event);
      const spot: BoothSpot = { id: newLocalId(), number: nextNumber(), x: clampPercent(p.x - 3), y: clampPercent(p.y - 3), w: 6, h: 6 };
      onChange?.([...booths, spot]);
      onSelect?.(spot);
    }}
    onPointerMove={event => {
      if (!drag.current || !editable) return;
      const p = point(event);
      drag.current.moved = true;
      onChange?.(booths.map(item => item.id === drag.current!.id ? { ...item, x: clampPercent(Math.min(100 - item.w, p.x - drag.current!.dx)), y: clampPercent(Math.min(100 - item.h, p.y - drag.current!.dy)) } : item));
    }}
    onPointerUp={() => { drag.current = null; force(n => n + 1); }}
    onPointerLeave={() => { drag.current = null; }}
  >
    {booths.map(spot => {
      const key = boothKey(spot.number);
      const label = labels[key];
      const lit = highlight && boothKey(highlight) === key;
      return <button
        key={spot.id}
        type="button"
        className={`fair-spot${label ? " is-taken" : ""}${lit ? " is-lit" : ""}${selectedId === spot.id ? " is-selected" : ""}${dim?.(spot) ? " is-dim" : ""}`}
        style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.w}%`, height: `${spot.h}%` }}
        aria-label={label ? `${spot.number} ${label.title}` : spot.number}
        title={label ? `${spot.number} · ${label.title}` : spot.number}
        onPointerDown={event => {
          if (!editable) return;
          event.stopPropagation();
          (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
          const p = point(event);
          drag.current = { id: spot.id, dx: p.x - spot.x, dy: p.y - spot.y, moved: false };
        }}
        onClick={() => onSelect?.(spot)}
      >
        <span className="fair-spot-number">{spot.number}</span>
        {label && <span className="fair-spot-name">{label.title}</span>}
      </button>;
    })}
  </div>;
}
