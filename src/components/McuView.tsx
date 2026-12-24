import { useCallback, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  MCU_NOTES,
  mcuFaderPercent,
  type McuState,
} from '../midi/mcuProtocol';

interface McuViewProps {
  mcuState: McuState;
  midiInConnected: boolean;
  onMcuNote: (note: number, pressed: boolean) => void;
  onMcuFader: (stripIndex: number, value14: number) => void;
  onMcuTouch: (stripIndex: number, touched: boolean) => void;
  onShiftBank: (delta: number) => void;
}

export function McuView({
  mcuState,
  midiInConnected,
  onMcuNote,
  onMcuFader,
  onMcuTouch,
  onShiftBank,
}: McuViewProps) {
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activePointersRef = useRef<Map<number, number>>(new Map());

  const updateFader = useCallback(
    (stripIndex: number, clientY: number) => {
      const el = trackRefs.current[stripIndex];
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      const norm = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const val14 = Math.max(0, Math.min(16383, Math.round(norm * 16383)));
      onMcuFader(stripIndex, val14);
    },
    [onMcuFader]
  );

  const handleFaderDown = useCallback(
    (stripIndex: number, e: ReactPointerEvent<HTMLDivElement>) => {
      const el = trackRefs.current[stripIndex];
      if (!el) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported capture
      }
      activePointersRef.current.set(e.pointerId, stripIndex);
      onMcuTouch(stripIndex, true);
      updateFader(stripIndex, e.clientY);
    },
    [onMcuTouch, updateFader]
  );

  const handleFaderMove = useCallback(
    (stripIndex: number, e: ReactPointerEvent<HTMLDivElement>) => {
      if (activePointersRef.current.get(e.pointerId) !== stripIndex) return;
      e.preventDefault();
      updateFader(stripIndex, e.clientY);
    },
    [updateFader]
  );

  const handleFaderEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const stripIndex = activePointersRef.current.get(e.pointerId);
      if (stripIndex === undefined) return;
      activePointersRef.current.delete(e.pointerId);
      onMcuTouch(stripIndex, false);
    },
    [onMcuTouch]
  );

  const transportButtons: { label: string; note: number; active: boolean; isRec?: boolean; isPlay?: boolean }[] = [
    { label: 'REW', note: MCU_NOTES.REW, active: mcuState.transport.rew },
    { label: 'FF', note: MCU_NOTES.FF, active: mcuState.transport.ff },
    { label: 'STOP', note: MCU_NOTES.STOP, active: mcuState.transport.stop },
    { label: 'PLAY', note: MCU_NOTES.PLAY, active: mcuState.transport.play, isPlay: true },
    { label: 'REC', note: MCU_NOTES.REC, active: mcuState.transport.rec, isRec: true },
    { label: 'LOOP', note: MCU_NOTES.CYCLE, active: mcuState.transport.cycle },
  ];

  const triggerMomentary = (note: number) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onMcuNote(note, true);
    },
    onPointerUp: () => onMcuNote(note, false),
    onPointerCancel: () => onMcuNote(note, false),
    onPointerLeave: () => onMcuNote(note, false),
  });

  return (
    <div
      data-testid="mcu-view"
      className="h-full w-full p-[4px] sm:p-[6px] hw-chassis flex flex-col gap-[4px] sm:gap-[6px]"
    >
      {/* Top Transport & Bank Strip */}
      <div className="shrink-0 hw-panel p-[4px] sm:p-[6px] flex flex-wrap items-center justify-between gap-[4px] sm:gap-[6px]">
        <div className="flex items-center gap-[4px]">
          {transportButtons.map((btn) => {
            const activeClass = btn.isRec
              ? 'bg-[var(--c-red)] text-white border border-[var(--c-red)] rounded-[var(--r-control)]'
              : btn.isPlay
                ? 'bg-[var(--c-green-surface)] text-[var(--c-green-fg)] border border-[var(--c-green-border)] rounded-[var(--r-control)]'
                : 'hw-btn-active';
            return (
              <button
                key={btn.label}
                type="button"
                aria-pressed={btn.active}
                {...triggerMomentary(btn.note)}
                className={`h-[32px] px-[8px] sm:px-[12px] text-[10px] sm:text-[11px] font-bold tracking-[0.03em] whitespace-nowrap cursor-pointer flex items-center gap-[5px] ${
                  btn.active ? activeClass : 'hw-btn text-[var(--c-fg)]'
                }`}
              >
                <span
                  className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] ${
                    btn.active
                      ? btn.isRec
                        ? 'bg-[var(--c-fg-bright)]'
                        : btn.isPlay
                          ? 'bg-[var(--c-green)]'
                          : 'bg-[var(--c-accent-fg)]'
                      : 'hw-led-off'
                  }`}
                />
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onShiftBank(-8);
              onMcuNote(MCU_NOTES.BANK_LEFT, true);
            }}
            onPointerUp={() => onMcuNote(MCU_NOTES.BANK_LEFT, false)}
            onPointerCancel={() => onMcuNote(MCU_NOTES.BANK_LEFT, false)}
            className="h-[32px] px-[8px] text-[10px] sm:text-[11px] font-semibold hw-btn cursor-pointer whitespace-nowrap"
          >
            BANK-
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onShiftBank(8);
              onMcuNote(MCU_NOTES.BANK_RIGHT, true);
            }}
            onPointerUp={() => onMcuNote(MCU_NOTES.BANK_RIGHT, false)}
            onPointerCancel={() => onMcuNote(MCU_NOTES.BANK_RIGHT, false)}
            className="h-[32px] px-[8px] text-[10px] sm:text-[11px] font-semibold hw-btn cursor-pointer whitespace-nowrap"
          >
            BANK+
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onShiftBank(-1);
              onMcuNote(MCU_NOTES.CH_LEFT, true);
            }}
            onPointerUp={() => onMcuNote(MCU_NOTES.CH_LEFT, false)}
            onPointerCancel={() => onMcuNote(MCU_NOTES.CH_LEFT, false)}
            className="h-[32px] px-[7px] text-[10px] sm:text-[11px] font-semibold hw-btn cursor-pointer whitespace-nowrap"
          >
            CH-
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onShiftBank(1);
              onMcuNote(MCU_NOTES.CH_RIGHT, true);
            }}
            onPointerUp={() => onMcuNote(MCU_NOTES.CH_RIGHT, false)}
            onPointerCancel={() => onMcuNote(MCU_NOTES.CH_RIGHT, false)}
            className="h-[32px] px-[7px] text-[10px] sm:text-[11px] font-semibold hw-btn cursor-pointer whitespace-nowrap"
          >
            CH+
          </button>
          <span
            className={`hidden md:flex h-[32px] px-[8px] hw-well text-[10px] items-center gap-[5px] whitespace-nowrap ${
              midiInConnected ? 'text-[#77DB91]' : 'text-[var(--c-well-muted)]'
            }`}
          >
            <span
              className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] ${
                midiInConnected ? 'bg-[var(--c-green)]' : 'hw-led-off'
              }`}
            />
            FB: {midiInConnected ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      {/* 8 MCU Channel Strips */}
      <div className="flex-1 min-h-0 grid grid-cols-8 gap-[3px] sm:gap-[6px]">
        {mcuState.strips.map((strip, idx) => {
          const pct = (strip.fader / 16383) * 100;
          const displayNum = mcuState.bankOffset + idx + 1;
          return (
            <div
              key={idx}
              className={`h-full min-w-0 hw-panel flex flex-col overflow-hidden ${
                strip.touched || strip.select ? 'border-[var(--c-accent)]/80' : ''
              }`}
            >
              {/* Channel Header */}
              <button
                type="button"
                aria-pressed={strip.select}
                aria-label={`Выбрать канал ${displayNum}`}
                {...triggerMomentary(MCU_NOTES.SELECT_BASE + idx)}
                className={`shrink-0 h-[26px] sm:h-[30px] border-b text-[9px] sm:text-[11px] font-bold cursor-pointer truncate px-[1px] sm:px-[2px] flex items-center justify-center gap-[3px] sm:gap-[4px] ${
                  strip.select
                    ? 'bg-[var(--c-accent-surface)] text-[var(--c-accent)] border-[var(--c-accent)]/70'
                    : 'bg-[var(--c-surface-alt)] text-[var(--c-fg)] border-[var(--c-line)]'
                }`}
              >
                <span
                  className={`inline-block w-[4px] h-[4px] rounded-[var(--r-led)] shrink-0 ${
                    strip.select ? 'hw-led-on' : 'hw-led-off'
                  }`}
                />
                CH{displayNum}
              </button>

              {/* MUTE / SOLO / REC buttons */}
              <div className="shrink-0 grid grid-cols-1 gap-[2px] sm:gap-[3px] p-[2px] sm:p-[4px] border-b border-[var(--c-line)]">
                <button
                  type="button"
                  aria-pressed={strip.mute}
                  aria-label={`Mute канал ${displayNum}`}
                  {...triggerMomentary(MCU_NOTES.MUTE_BASE + idx)}
                  className={`h-[26px] text-[10px] font-bold cursor-pointer ${
                    strip.mute
                      ? 'bg-[var(--c-accent-surface)] text-[var(--c-accent)] border border-[var(--c-accent)] rounded-[var(--r-control)]'
                      : 'hw-btn text-[var(--c-muted)]'
                  }`}
                >
                  M
                </button>
                <button
                  type="button"
                  aria-pressed={strip.solo}
                  aria-label={`Solo канал ${displayNum}`}
                  {...triggerMomentary(MCU_NOTES.SOLO_BASE + idx)}
                  className={`h-[26px] text-[10px] font-bold cursor-pointer ${
                    strip.solo
                      ? 'bg-[var(--c-amber-surface)] text-[var(--c-amber)] border border-[var(--c-amber)] rounded-[var(--r-control)]'
                      : 'hw-btn text-[var(--c-muted)]'
                  }`}
                >
                  S
                </button>
                <button
                  type="button"
                  aria-pressed={strip.recArm}
                  aria-label={`Rec arm канал ${displayNum}`}
                  {...triggerMomentary(MCU_NOTES.REC_ARM_BASE + idx)}
                  className={`h-[26px] text-[10px] font-bold cursor-pointer ${
                    strip.recArm
                      ? 'bg-[var(--c-red-surface)] text-[var(--c-fg-bright)] border border-[var(--c-red)] rounded-[var(--r-control)]'
                      : 'hw-btn text-[var(--c-muted)]'
                  }`}
                >
                  R
                </button>
              </div>

              {/* 14-bit Pitch Bend Fader */}
              <div
                ref={(node) => {
                  trackRefs.current[idx] = node;
                }}
                role="slider"
                tabIndex={0}
                aria-label={`MCU фейдер канал ${displayNum}`}
                aria-valuemin={0}
                aria-valuemax={16383}
                aria-valuenow={strip.fader}
                data-testid={`mcu-fader-${idx}`}
                onPointerDown={(e) => handleFaderDown(idx, e)}
                onPointerMove={(e) => handleFaderMove(idx, e)}
                onPointerUp={handleFaderEnd}
                onPointerCancel={handleFaderEnd}
                onLostPointerCapture={handleFaderEnd}
                onContextMenu={(e) => e.preventDefault()}
                className="touch-surface relative flex-1 w-full bg-[var(--c-surface-track)] cursor-ns-resize overflow-hidden py-[8px]"
              >
                {/* Scale ticks */}
                <div className="pointer-events-none absolute inset-x-[6px] top-[20%] h-[1px] bg-[var(--c-line)]" />
                <div className="pointer-events-none absolute inset-x-[4px] top-1/2 h-[1px] bg-[var(--c-line-strong)]" />
                <div className="pointer-events-none absolute inset-x-[6px] top-[80%] h-[1px] bg-[var(--c-line)]" />

                {/* Recessed slot & aligned hardware fader cap */}
                <div className="pointer-events-none absolute top-[8px] bottom-[8px] inset-x-0">
                  <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[6px] bg-[var(--c-well)] border border-[var(--c-line)] rounded-[1px]">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`absolute inset-x-0 bottom-0 ${
                        strip.touched ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-line-strong)]'
                      }`}
                    />
                  </div>

                  {/* Hardware fader cap */}
                  <div
                    style={{
                      bottom: `clamp(0px, calc(${pct}% - 8px), calc(100% - 16px))`,
                    }}
                    className={`absolute left-1/2 -translate-x-1/2 w-[84%] sm:w-[78%] max-w-[44px] h-[16px] flex items-center justify-center rounded-[var(--r-control)] ${
                      strip.touched
                        ? 'bg-[var(--c-accent-surface)] border border-[var(--c-accent)]'
                        : 'hw-fader-cap'
                    }`}
                  >
                    <div
                      className={`w-[70%] h-[2px] ${
                        strip.touched ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-accent-fg)]'
                      }`}
                    />
                  </div>
                </div>
              </div>

              <div
                className={`shrink-0 h-[24px] sm:h-[26px] border-t border-[var(--c-line)] hw-well mx-[2px] sm:mx-[4px] mb-[2px] sm:mb-[4px] flex items-center justify-center text-[9px] sm:text-[11px] font-bold ${
                  strip.touched ? 'text-[var(--c-accent)]' : 'text-[var(--c-well-fg)]'
                }`}
              >
                {mcuFaderPercent(strip.fader)}%
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
