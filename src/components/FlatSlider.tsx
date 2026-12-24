import { useCallback, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface FlatSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (val: number) => string;
  testId?: string;
  onChange: (next: number) => void;
}

export function FlatSlider({
  label,
  value,
  min,
  max,
  step = 1,
  format,
  testId,
  onChange,
}: FlatSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<number | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  const applyClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const norm = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const raw = min + norm * (max - min);
      const stepped = Math.round(raw / step) * step;
      const next = Math.max(min, Math.min(max, Number(stepped.toFixed(4))));
      onChange(next);
    },
    [max, min, onChange, step]
  );

  const handleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture
    }
    draggingRef.current = e.pointerId;
    applyClientX(e.clientX);
  };

  const handleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingRef.current !== e.pointerId) return;
    e.preventDefault();
    applyClientX(e.clientX);
  };

  const handleEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (draggingRef.current === e.pointerId) {
      draggingRef.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-[3px] min-w-0">
      <div className="flex items-center justify-between text-[10px] leading-none">
        <span className="text-[var(--c-muted)] font-semibold truncate">{label}</span>
        <span className="text-[var(--c-accent)] font-data font-bold shrink-0 ml-[6px]">
          {format ? format(clamped) : clamped}
        </span>
      </div>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        data-testid={testId}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleEnd}
        onPointerCancel={handleEnd}
        onLostPointerCapture={handleEnd}
        onContextMenu={(e) => e.preventDefault()}
        className="touch-surface relative h-[26px] w-full hw-well cursor-ew-resize overflow-hidden"
      >
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-white/10" />
        <div
          style={{ width: `${pct}%`, backgroundColor: 'color-mix(in srgb, var(--c-accent) 32%, transparent)' }}
          className="pointer-events-none absolute inset-y-0 left-0 border-r border-[var(--c-accent)]"
        />
        <div
          style={{ left: `clamp(1px, calc(${pct}% - 2px), calc(100% - 5px))` }}
          className="pointer-events-none absolute inset-y-[2px] w-[4px] bg-[#F3F2ED] rounded-[1px]"
        />
      </div>
    </div>
  );
}
