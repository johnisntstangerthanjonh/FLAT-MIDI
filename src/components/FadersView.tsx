import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { MidiPreset } from '../midi/presets';
import { clamp7, resolveChannel } from '../midi/protocol';

interface FadersViewProps {
  preset: MidiPreset;
  values: number[];
  onChangeFader: (index: number, channel: number, cc: number, value: number) => void;
}

export function FadersView({ preset, values, onChangeFader }: FadersViewProps) {
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activePointersRef = useRef<Map<number, number>>(new Map());
  const [activeIndices, setActiveIndices] = useState<Set<number>>(() => new Set());

  const syncActive = useCallback(() => {
    setActiveIndices(new Set(activePointersRef.current.values()));
  }, []);

  const updateFader = useCallback(
    (index: number, clientY: number) => {
      const el = trackRefs.current[index];
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      const norm = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const val = clamp7(norm * 127);
      const cfg = preset.faders[index];
      const ch = resolveChannel(cfg.channel, preset.globalChannel);
      onChangeFader(index, ch, cfg.cc, val);
    },
    [onChangeFader, preset.faders, preset.globalChannel]
  );

  const handlePointerDown = useCallback(
    (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
      const el = trackRefs.current[index];
      if (!el) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      activePointersRef.current.set(e.pointerId, index);
      syncActive();
      updateFader(index, e.clientY);
    },
    [syncActive, updateFader]
  );

  const handlePointerMove = useCallback(
    (index: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointersRef.current.get(e.pointerId) !== index) return;
      e.preventDefault();
      updateFader(index, e.clientY);
    },
    [updateFader]
  );

  const handlePointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      activePointersRef.current.delete(e.pointerId);
      syncActive();
    },
    [syncActive]
  );

  return (
    <div
      data-testid="faders-grid"
      className="h-full w-full p-[4px] sm:p-[6px] hw-chassis grid grid-cols-8 gap-[3px] sm:gap-[6px]"
    >
      {preset.faders.map((cfg, index) => {
        const val = values[index] ?? 0;
        const pct = (val / 127) * 100;
        const isActive = activeIndices.has(index);
        const ch = resolveChannel(cfg.channel, preset.globalChannel);

        return (
          <div
            key={index}
            className={`h-full min-w-0 hw-panel flex flex-col overflow-hidden ${
              isActive ? 'border-[var(--c-accent)]' : ''
            }`}
          >
            <div
              className={`shrink-0 px-[4px] py-[6px] border-b text-center leading-tight ${
                isActive
                  ? 'bg-[var(--c-accent-surface)] text-[var(--c-fg-bright)] border-[var(--c-accent)]/60'
                  : 'bg-[var(--c-surface-alt)] text-[var(--c-fg)] border-[var(--c-line)]'
              }`}
            >
              <div className="flex justify-center mb-[3px]">
                <span
                  className={`inline-block w-[16px] h-[3px] rounded-[var(--r-led)] ${
                    isActive ? 'hw-led-on' : 'hw-led-off'
                  }`}
                />
              </div>
              <div className="text-[9px] sm:text-[11px] font-bold truncate tracking-[0.02em] sm:tracking-[0.04em]">
                {cfg.label}
              </div>
              <div className="font-data text-[8px] sm:text-[9px] text-[var(--c-muted)]">CC{cfg.cc}</div>
            </div>

            <div
              ref={(node) => {
                trackRefs.current[index] = node;
              }}
              role="slider"
              tabIndex={0}
              aria-label={`${cfg.label} CC${cfg.cc} канал ${ch}`}
              aria-valuemin={0}
              aria-valuemax={127}
              aria-valuenow={val}
              data-testid={`fader-${index}`}
              data-active={isActive ? 'true' : 'false'}
              onPointerDown={(e) => handlePointerDown(index, e)}
              onPointerMove={(e) => handlePointerMove(index, e)}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onLostPointerCapture={handlePointerEnd}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                let next: number | null = null;
                if (e.key === 'ArrowUp') next = clamp7(val + 1);
                if (e.key === 'ArrowDown') next = clamp7(val - 1);
                if (e.key === 'PageUp') next = clamp7(val + 8);
                if (e.key === 'PageDown') next = clamp7(val - 8);
                if (e.key === 'Home') next = 0;
                if (e.key === 'End') next = 127;
                if (next !== null) {
                  e.preventDefault();
                  onChangeFader(index, ch, cfg.cc, next);
                }
              }}
              className="touch-surface relative flex-1 w-full bg-[var(--c-surface-track)] cursor-ns-resize overflow-hidden"
            >
              {/* Scale ticks */}
              <div className="pointer-events-none absolute inset-x-[18%] top-[12.5%] h-[1px] bg-[var(--c-line-subtle)]" />
              <div className="pointer-events-none absolute inset-x-[14%] top-1/4 h-[1px] bg-[var(--c-line)]" />
              <div className="pointer-events-none absolute inset-x-[10%] top-1/2 h-[1px] bg-[var(--c-line-strong)]" />
              <div className="pointer-events-none absolute inset-x-[14%] top-3/4 h-[1px] bg-[var(--c-line)]" />
              <div className="pointer-events-none absolute inset-x-[18%] top-[87.5%] h-[1px] bg-[var(--c-line-subtle)]" />

              {/* Recessed slot + aligned fill + physical fader cap */}
              <div className="pointer-events-none absolute inset-y-[12px] inset-x-0">
                <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[6px] hw-well overflow-hidden">
                  <div
                    style={{ height: `${pct}%` }}
                    className={`absolute inset-x-0 bottom-0 ${
                      isActive ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-accent-soft)]'
                    }`}
                  />
                </div>

                <div
                  style={{ bottom: `clamp(0px, calc(${pct}% - 10px), calc(100% - 20px))` }}
                  className="absolute left-1/2 -translate-x-1/2 w-[84%] sm:w-[78%] max-w-[54px] h-[18px] sm:h-[20px] hw-fader-cap flex items-center justify-center"
                >
                  <div
                    className={`w-[68%] h-[2px] ${
                      isActive ? 'bg-[var(--c-accent)]' : 'hw-fader-cap-line'
                    }`}
                  />
                </div>
              </div>
            </div>

            <div
              className={`shrink-0 px-[2px] sm:px-[4px] py-[4px] sm:py-[5px] border-t border-[var(--c-well-border)] bg-[var(--c-well)] font-data text-center text-[9px] sm:text-[12px] font-bold ${
                isActive ? 'text-[var(--c-accent)]' : 'text-[var(--c-well-fg)]'
              }`}
            >
              {String(val).padStart(3, '0')}
            </div>
          </div>
        );
      })}
    </div>
  );
}
