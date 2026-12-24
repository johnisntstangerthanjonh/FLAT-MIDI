import { useCallback, useMemo, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  MOD_CC_SHORTCUTS,
  MOD_DIVISIONS,
  MOD_WAVEFORMS,
  buildModWaveformPoints,
  type ModDivision,
  type ModMatrixPreset,
  type ModSlotConfig,
  type ModWaveform,
} from '../midi/modEngine';
import type { MidiPreset } from '../midi/presets';
import { resolveChannel } from '../midi/protocol';
import { THEME_OPTIONS, type AppTheme } from '../utils/theme';
import { FlatSlider } from './FlatSlider';

export interface ModLiveSlotState {
  phase01: number;
  ccValue: number;
}

interface ModViewProps {
  preset: MidiPreset;
  liveSlots: ModLiveSlotState[];
  theme: AppTheme;
  onToggleMaster: () => void;
  onSyncPhases: () => void;
  onUpdateMorph: (morphRateX: number, morphDepthY: number) => void;
  onUpdateSlot: (id: number, patch: Partial<ModSlotConfig>) => void;
  onUpdateMod: (patch: Partial<ModMatrixPreset>) => void;
}

export function ModView({
  preset,
  liveSlots,
  theme,
  onToggleMaster,
  onSyncPhases,
  onUpdateMorph,
  onUpdateSlot,
}: ModViewProps) {
  const mod = preset.mod;
  const tc = THEME_OPTIONS[theme];
  const morphRef = useRef<HTMLDivElement | null>(null);
  const draggingMorphRef = useRef<number | null>(null);

  const updateMorphFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = morphRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
      const rateX = Math.round(0.25 * Math.pow(16, nx) * 100) / 100;
      const depthY = Math.round(ny * 1.5 * 100) / 100;
      onUpdateMorph(rateX, depthY);
    },
    [onUpdateMorph]
  );

  const morphNormX = useMemo(() => {
    const r = Math.max(0.25, Math.min(4, mod.morphRateX));
    return Math.log(r / 0.25) / Math.log(16);
  }, [mod.morphRateX]);
  const morphNormY = useMemo(
    () => Math.max(0, Math.min(1, mod.morphDepthY / 1.5)),
    [mod.morphDepthY]
  );

  return (
    <div
      data-testid="mod-view"
      className="h-full w-full p-[4px] sm:p-[6px] hw-chassis flex flex-col gap-[4px] sm:gap-[6px] overflow-y-auto"
    >
      {/* Master Rack Header + X-Y Vector Morph Macro */}
      <div className="shrink-0 hw-panel p-[6px] sm:p-[8px] grid grid-cols-1 md:grid-cols-[1fr_220px] gap-[6px] sm:gap-[8px] items-center">
        <div className="flex flex-wrap items-center gap-[4px] sm:gap-[6px]">
          <button
            type="button"
            data-testid="mod-master-run"
            aria-pressed={mod.masterRun}
            onClick={onToggleMaster}
            className={`h-[32px] [@media(max-height:460px)]:h-[28px] sm:h-[36px] px-[10px] sm:px-[14px] text-[11px] sm:text-[12px] font-bold tracking-[0.04em] flex items-center gap-[6px] cursor-pointer whitespace-nowrap ${
              mod.masterRun ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            <span
              className={`inline-block w-[7px] h-[7px] rounded-[var(--r-led)] ${
                mod.masterRun ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
              }`}
            />
            {mod.masterRun ? 'MOD: RUN' : 'MOD: STOP'}
          </button>

          <button
            type="button"
            data-testid="mod-sync-btn"
            onClick={onSyncPhases}
            className="h-[32px] [@media(max-height:460px)]:h-[28px] sm:h-[36px] px-[9px] sm:px-[12px] hw-btn text-[10px] sm:text-[11px] font-bold cursor-pointer whitespace-nowrap"
          >
            PHASE SYNC
          </button>

          <button
            type="button"
            onClick={() => onUpdateMorph(1, 1)}
            className="h-[32px] [@media(max-height:460px)]:h-[28px] sm:h-[36px] px-[8px] sm:px-[10px] hw-btn text-[10px] sm:text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            RESET 1×
          </button>

          <div className="flex items-center gap-[4px] sm:gap-[6px]">
            <span className="h-[30px] [@media(max-height:460px)]:h-[26px] sm:h-[36px] px-[8px] sm:px-[10px] hw-well text-[10px] sm:text-[11px] text-[var(--c-well-fg)] flex items-center whitespace-nowrap">
              {preset.bpm} BPM
            </span>
            <span
              style={{ color: tc.traceAccent }}
              className="h-[30px] [@media(max-height:460px)]:h-[26px] sm:h-[36px] px-[8px] sm:px-[10px] hw-well text-[10px] sm:text-[11px] flex items-center whitespace-nowrap"
            >
              RATE {mod.morphRateX.toFixed(2)}× · DEPTH {Math.round(mod.morphDepthY * 100)}%
            </span>
          </div>
        </div>

        {/* Compact X-Y Vector Morph Pad */}
        <div className="flex flex-col gap-[2px]">
          <div className="flex justify-between text-[9px] text-[var(--c-muted)] tracking-[0.04em]">
            <span>VECTOR MORPH (X: RATE · Y: DEPTH)</span>
          </div>
          <div
            ref={morphRef}
            data-testid="mod-morph-pad"
            onPointerDown={(e: ReactPointerEvent<HTMLDivElement>) => {
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
              draggingMorphRef.current = e.pointerId;
              updateMorphFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e: ReactPointerEvent<HTMLDivElement>) => {
              if (draggingMorphRef.current !== e.pointerId) return;
              e.preventDefault();
              updateMorphFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={(e: ReactPointerEvent<HTMLDivElement>) => {
              if (draggingMorphRef.current === e.pointerId) {
                draggingMorphRef.current = null;
              }
            }}
            onPointerCancel={() => {
              draggingMorphRef.current = null;
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="touch-surface relative h-[52px] w-full hw-well cursor-crosshair overflow-hidden"
          >
            <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-white/10" />
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-white/10" />
            <div
              style={{ left: `${morphNormX * 100}%`, backgroundColor: tc.traceAccent, opacity: 0.7 }}
              className="pointer-events-none absolute inset-y-0 w-[1px]"
            />
            <div
              style={{ top: `${(1 - morphNormY) * 100}%`, backgroundColor: tc.traceAccent, opacity: 0.7 }}
              className="pointer-events-none absolute inset-x-0 h-[1px]"
            />
            <div
              style={{
                left: `calc(${morphNormX * 100}% - 5px)`,
                top: `calc(${(1 - morphNormY) * 100}% - 5px)`,
                backgroundColor: tc.traceAccent,
              }}
              className="pointer-events-none absolute w-[10px] h-[10px] border border-[#F3F2ED] rounded-[var(--r-led)]"
            />
          </div>
        </div>
      </div>

      {/* 2x2 LFO / S&H / Drift Rack Modules */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-[6px]">
        {mod.slots.map((slot, idx) => {
          const live = liveSlots[idx] ?? { phase01: 0, ccValue: slot.offset };
          const ch = resolveChannel(slot.channel, preset.globalChannel);
          const isRunning = mod.masterRun && slot.enabled;
          const wavePts = buildModWaveformPoints(slot, mod.morphDepthY, 240, 56, 64);
          const playX = Math.max(0, Math.min(240, live.phase01 * 240));
          const playY = 4 + (1 - live.ccValue / 127) * 48;

          return (
            <section
              key={slot.id}
              data-testid={`mod-slot-${slot.id}`}
              className={`hw-panel p-[8px] [@media(max-height:460px)]:p-[6px] sm:p-[10px] flex flex-col gap-[6px] [@media(max-height:460px)]:gap-[4px] sm:gap-[8px] ${
                isRunning ? 'border-[var(--c-accent)]' : ''
              }`}
            >
              {/* Module Header */}
              <div className="flex flex-wrap items-center justify-between gap-[4px] border-b border-[var(--c-line)] pb-[5px] [@media(max-height:460px)]:pb-[4px]">
                <div className="flex items-center gap-[6px]">
                  <button
                    type="button"
                    aria-pressed={slot.enabled}
                    data-testid={`mod-slot-toggle-${slot.id}`}
                    onClick={() => onUpdateSlot(slot.id, { enabled: !slot.enabled })}
                    className={`h-[28px] px-[8px] text-[10px] font-bold flex items-center gap-[6px] cursor-pointer ${
                      slot.enabled ? 'hw-btn-active' : 'hw-btn'
                    }`}
                  >
                    <span
                      className={`inline-block w-[6px] h-[6px] rounded-[var(--r-led)] ${
                        isRunning
                          ? 'bg-[var(--c-accent-fg)]'
                          : slot.enabled
                            ? 'bg-[var(--c-accent-fg)] opacity-60'
                            : 'hw-led-off'
                      }`}
                    />
                    {slot.label}
                  </button>

                  <select
                    aria-label={`${slot.label} канал`}
                    value={slot.channel}
                    onChange={(e) => onUpdateSlot(slot.id, { channel: Number(e.target.value) })}
                    className="h-[28px] pl-[6px] pr-[22px] hw-well text-[var(--c-well-fg)] text-[10px]"
                  >
                    <option value={0}>GLB ({ch})</option>
                    {Array.from({ length: 16 }, (_, ci) => (
                      <option key={ci + 1} value={ci + 1}>
                        CH {ci + 1}
                      </option>
                    ))}
                  </select>

                  <label className="flex items-center gap-[3px] text-[10px] text-[var(--c-muted)]">
                    <span>CC</span>
                    <input
                      type="number"
                      min={0}
                      max={127}
                      value={slot.cc}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) {
                          onUpdateSlot(slot.id, { cc: Math.max(0, Math.min(127, n)) });
                        }
                      }}
                      className="h-[28px] w-[48px] px-[5px] hw-well text-[var(--c-well-fg)] text-[11px]"
                    />
                  </label>
                </div>

                {/* Live OLED Readout */}
                <div className="hw-well px-[8px] h-[28px] flex items-center gap-[6px]">
                  <span className="text-[9px] text-[var(--c-well-muted)]">OUT</span>
                  <span
                    data-testid={`mod-slot-val-${slot.id}`}
                    style={isRunning ? { color: tc.traceAccent } : undefined}
                    className="text-[12px] font-bold text-[var(--c-well-fg)]"
                  >
                    {String(live.ccValue).padStart(3, '0')}
                  </span>
                </div>
              </div>

              {/* Quick CC Target Chips */}
              <div className="flex flex-wrap items-center gap-[3px]">
                {MOD_CC_SHORTCUTS.map((sc) => {
                  const active = slot.cc === sc.cc;
                  return (
                    <button
                      key={sc.cc}
                      type="button"
                      onClick={() => onUpdateSlot(slot.id, { cc: sc.cc })}
                      className={`h-[22px] px-[6px] text-[9px] font-semibold cursor-pointer rounded-[var(--r-control)] ${
                        active
                          ? 'bg-[var(--c-accent-surface)] text-[var(--c-accent)] border border-[var(--c-accent)]'
                          : 'hw-btn text-[var(--c-muted)]'
                      }`}
                    >
                      {sc.label} {sc.cc}
                    </button>
                  );
                })}
              </div>

              {/* OLED Oscilloscope + Vertical Level Bar */}
              <div className="flex items-stretch gap-[6px]">
                <div className="flex-1 h-[54px] [@media(max-height:460px)]:h-[40px] sm:h-[60px] hw-well relative overflow-hidden">
                  <svg
                    viewBox="0 0 240 56"
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                  >
                    <line x1="0" y1="28" x2="240" y2="28" stroke={tc.traceGrid} strokeWidth="1" />
                    <line x1="60" y1="0" x2="60" y2="56" stroke={tc.traceGrid} strokeWidth="1" />
                    <line x1="120" y1="0" x2="120" y2="56" stroke={tc.traceGrid} strokeWidth="1" />
                    <line x1="180" y1="0" x2="180" y2="56" stroke={tc.traceGrid} strokeWidth="1" />

                    <polyline
                      points={wavePts}
                      fill="none"
                      stroke={isRunning ? tc.traceAccent : slot.enabled ? tc.traceAmber : '#5C5B57'}
                      strokeWidth="1.75"
                    />

                    <line
                      x1={playX}
                      y1="0"
                      x2={playX}
                      y2="56"
                      stroke={isRunning ? tc.traceIvory : '#4B4E57'}
                      strokeWidth="1"
                    />
                    <rect
                      x={Math.max(0, Math.min(234, playX - 3))}
                      y={Math.max(0, Math.min(50, playY - 3))}
                      width="6"
                      height="6"
                      fill={isRunning ? tc.traceAccent : '#8E8C84'}
                    />
                  </svg>
                </div>

                <div className="w-[10px] hw-well relative overflow-hidden shrink-0">
                  <div
                    style={{
                      height: `${Math.round((live.ccValue / 127) * 100)}%`,
                      backgroundColor: isRunning ? tc.traceAccent : '#565A64',
                    }}
                    className="absolute inset-x-0 bottom-0"
                  />
                </div>
              </div>

              {/* Waveform selector */}
              <div className="grid grid-cols-7 gap-[3px]">
                {MOD_WAVEFORMS.map((w) => {
                  const active = slot.waveform === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateSlot(slot.id, { waveform: w.id as ModWaveform })}
                      className={`h-[26px] text-[9px] sm:text-[10px] font-bold cursor-pointer ${
                        active ? 'hw-btn-active' : 'hw-btn'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>

              {/* Division selector */}
              <div className="grid grid-cols-8 gap-[2px]">
                {MOD_DIVISIONS.map((div) => {
                  const active = slot.division === div;
                  return (
                    <button
                      key={div}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onUpdateSlot(slot.id, { division: div as ModDivision })}
                      className={`h-[24px] [@media(max-height:460px)]:h-[21px] text-[8px] sm:text-[9px] px-[1px] font-semibold cursor-pointer rounded-[var(--r-control)] ${
                        active
                          ? 'bg-[var(--c-amber-surface)] text-[var(--c-amber)] border border-[var(--c-amber-border)]'
                          : 'hw-btn text-[var(--c-muted)]'
                      }`}
                    >
                      {div}
                    </button>
                  );
                })}
              </div>

              {/* Depth / Offset / Smooth / Phase sliders */}
              <div className="grid grid-cols-2 [@media(max-height:460px)]:grid-cols-4 sm:grid-cols-4 gap-[6px] [@media(max-height:460px)]:gap-[4px]">
                <FlatSlider
                  label="DEPTH"
                  value={slot.depthPct}
                  min={0}
                  max={100}
                  format={(v) => `${v}%`}
                  onChange={(depthPct) => onUpdateSlot(slot.id, { depthPct })}
                />
                <FlatSlider
                  label="OFFSET"
                  value={slot.offset}
                  min={0}
                  max={127}
                  onChange={(offset) => onUpdateSlot(slot.id, { offset })}
                />
                <FlatSlider
                  label="SMOOTH"
                  value={Math.round(slot.smoothing * 100)}
                  min={0}
                  max={95}
                  format={(v) => `${v}%`}
                  onChange={(v) => onUpdateSlot(slot.id, { smoothing: v / 100 })}
                />
                <FlatSlider
                  label="PHASE"
                  value={slot.phaseDeg}
                  min={0}
                  max={360}
                  step={15}
                  format={(v) => `${v}°`}
                  onChange={(phaseDeg) => onUpdateSlot(slot.id, { phaseDeg })}
                />
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
