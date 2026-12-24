import { useMemo, useRef } from 'react';
import {
  DIVISION_OPTIONS,
  buildArpSequence,
  type ArpPattern,
  type GridDivision,
} from '../midi/arpEngine';
import type { ArpPreset, MidiPreset } from '../midi/presets';
import { noteName, resolveChannel } from '../midi/protocol';
import { FlatSlider } from './FlatSlider';

export interface ArpPulseInfo {
  note: number | null;
  seqIndex: number;
  velocity: number;
  skipped: boolean;
  on: boolean;
}

interface ArpViewProps {
  preset: MidiPreset;
  arpActiveNotes: number[];
  arpPulse: ArpPulseInfo;
  onUpdateBpm: (bpm: number) => void;
  onUpdateArp: (patch: Partial<ArpPreset>) => void;
  onTriggerArpKeyDown: (note: number) => void;
  onTriggerArpKeyUp: (note: number) => void;
  onClearLatch: () => void;
}

const PATTERN_OPTIONS: { id: ArpPattern; label: string }[] = [
  { id: 'up', label: 'UP' },
  { id: 'down', label: 'DOWN' },
  { id: 'up-down', label: 'UP/DN' },
  { id: 'random', label: 'RAND' },
];

const MINI_NOTES = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72];

export function ArpView({
  preset,
  arpActiveNotes,
  arpPulse,
  onUpdateBpm,
  onUpdateArp,
  onTriggerArpKeyDown,
  onTriggerArpKeyUp,
  onClearLatch,
}: ArpViewProps) {
  const a = preset.arp;
  const channel = resolveChannel(a.channel, preset.globalChannel);
  const tapsRef = useRef<number[]>([]);

  const sequence = useMemo(
    () => buildArpSequence(arpActiveNotes, a.pattern, a.octaves),
    [a.octaves, a.pattern, arpActiveNotes]
  );

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapsRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapsRef.current = recent.slice(-5);
    if (tapsRef.current.length >= 2) {
      let sum = 0;
      for (let i = 1; i < tapsRef.current.length; i++) {
        sum += tapsRef.current[i] - tapsRef.current[i - 1];
      }
      const avg = sum / (tapsRef.current.length - 1);
      const bpm = Math.max(40, Math.min(240, Math.round(60000 / avg)));
      onUpdateBpm(bpm);
    }
  };

  const activePitchClass = arpPulse.on && arpPulse.note !== null ? arpPulse.note % 12 : null;

  return (
    <div
      data-testid="arp-view"
      className="h-full w-full p-[4px] sm:p-[6px] hw-chassis flex flex-col gap-[4px] sm:gap-[6px] overflow-y-auto"
    >
      <div className="max-w-[1160px] w-full mx-auto flex flex-col gap-[4px] sm:gap-[6px] flex-1 min-h-0">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[4px] sm:gap-[6px]">
          {/* Clock & Modes */}
          <section className="hw-panel p-[8px] [@media(max-height:460px)]:p-[6px] sm:p-[10px] flex flex-col gap-[6px] [@media(max-height:460px)]:gap-[4px] sm:gap-[8px]">
            <div className="flex items-center justify-between border-b border-[var(--c-line)] pb-[6px]">
              <div className="flex items-center gap-[8px]">
                <span
                  data-testid="arp-clock-led"
                  className={`inline-block w-[8px] h-[8px] rounded-[1px] ${
                    arpPulse.on
                      ? arpPulse.skipped
                        ? 'bg-[var(--c-line-strong)]'
                        : 'hw-led-on'
                      : 'hw-led-off'
                  }`}
                />
                <h2 className="text-[11px] font-bold tracking-[0.05em] text-[var(--c-fg)]">
                  CLOCK / NOTE REPEAT
                </h2>
              </div>
              <span className="text-[10px] text-[var(--c-muted)]">CH {channel}</span>
            </div>

            <div className="flex items-center justify-between gap-[6px]">
              <span className="text-[11px] text-[var(--c-muted)]">BPM</span>
              <div className="flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={() => onUpdateBpm(Math.max(40, preset.bpm - 1))}
                  className="h-[30px] w-[30px] hw-btn font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="h-[30px] min-w-[54px] hw-well flex items-center justify-center text-[13px] font-bold text-[var(--c-well-fg)]">
                  {preset.bpm}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateBpm(Math.min(240, preset.bpm + 1))}
                  className="h-[30px] w-[30px] hw-btn font-bold cursor-pointer"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="h-[30px] px-[10px] hw-btn text-[11px] font-bold cursor-pointer"
                >
                  TAP
                </button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-[3px]">
              {DIVISION_OPTIONS.map((div: GridDivision) => (
                <button
                  key={div}
                  type="button"
                  aria-pressed={a.division === div}
                  onClick={() => onUpdateArp({ division: div })}
                  className={`h-[30px] text-[10px] sm:text-[11px] font-semibold cursor-pointer ${
                    a.division === div ? 'hw-btn-active' : 'hw-btn'
                  }`}
                >
                  {div}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-[6px]">
              <button
                type="button"
                aria-pressed={a.enabled}
                data-testid="arp-enable-btn"
                onClick={() => onUpdateArp({ enabled: !a.enabled })}
                className={`h-[34px] text-[11px] font-bold cursor-pointer flex items-center justify-center gap-[6px] ${
                  a.enabled ? 'hw-btn-active' : 'hw-btn'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-[5px] h-[5px] rounded-[var(--r-led)] ${
                    a.enabled ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
                  }`}
                />
                ARP: {a.enabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                aria-pressed={a.noteRepeat}
                data-testid="repeat-enable-btn"
                onClick={() => onUpdateArp({ noteRepeat: !a.noteRepeat })}
                className={`h-[34px] text-[11px] font-bold cursor-pointer flex items-center justify-center gap-[6px] ${
                  a.noteRepeat ? 'hw-btn-active' : 'hw-btn'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-[5px] h-[5px] rounded-[var(--r-led)] ${
                    a.noteRepeat ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
                  }`}
                />
                REPEAT: {a.noteRepeat ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>

          {/* Arp Params */}
          <section className="hw-panel p-[8px] [@media(max-height:460px)]:p-[6px] sm:p-[10px] flex flex-col gap-[6px] [@media(max-height:460px)]:gap-[4px] sm:gap-[8px]">
            <div className="flex items-center justify-between border-b border-[var(--c-line)] pb-[6px]">
              <h2 className="text-[11px] font-bold tracking-[0.05em] text-[var(--c-fg)]">
                ARPEGGIATOR
              </h2>
              <button
                type="button"
                onClick={onClearLatch}
                className="h-[24px] px-[8px] hw-btn text-[10px] font-semibold cursor-pointer"
              >
                CLEAR
              </button>
            </div>

            <div className="grid grid-cols-4 gap-[3px]">
              {PATTERN_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={a.pattern === p.id}
                  onClick={() => onUpdateArp({ pattern: p.id })}
                  className={`h-[30px] text-[11px] font-semibold cursor-pointer ${
                    a.pattern === p.id ? 'hw-btn-active' : 'hw-btn'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-[6px]">
              <span className="text-[11px] text-[var(--c-muted)]">ОКТАВЫ</span>
              <div className="flex items-center gap-[4px]">
                {[1, 2, 3].map((oct) => (
                  <button
                    key={oct}
                    type="button"
                    aria-pressed={a.octaves === oct}
                    onClick={() => onUpdateArp({ octaves: oct })}
                    className={`h-[28px] w-[36px] text-[11px] font-semibold cursor-pointer ${
                      a.octaves === oct ? 'hw-btn-active' : 'hw-btn'
                    }`}
                  >
                    {oct}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-[6px]">
              <span className="text-[11px] text-[var(--c-muted)]">GATE</span>
              <div className="flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={() => onUpdateArp({ gatePct: Math.max(20, a.gatePct - 5) })}
                  className="h-[28px] w-[28px] hw-btn font-bold cursor-pointer"
                >
                  -
                </button>
                <span className="h-[28px] min-w-[50px] hw-well flex items-center justify-center text-[11px] text-[var(--c-well-fg)]">
                  {a.gatePct}%
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateArp({ gatePct: Math.min(95, a.gatePct + 5) })}
                  className="h-[28px] w-[28px] hw-btn font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-[6px]">
              <span className="text-[11px] text-[var(--c-muted)]">LATCH (УДЕРЖАНИЕ)</span>
              <button
                type="button"
                aria-pressed={a.latch}
                onClick={() => onUpdateArp({ latch: !a.latch })}
                className={`h-[28px] min-w-[72px] text-[11px] font-bold cursor-pointer ${
                  a.latch ? 'hw-btn-active' : 'hw-btn'
                }`}
              >
                {a.latch ? 'ON' : 'OFF'}
              </button>
            </div>
          </section>
        </div>

        {/* Humanize & Groove Feel Controls */}
        <section
          data-testid="arp-humanize"
          className="hw-panel p-[8px] [@media(max-height:460px)]:p-[6px] sm:p-[10px] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-[6px] [@media(max-height:460px)]:gap-[4px] sm:gap-[8px]"
        >
          <FlatSlider
            label="SWING"
            value={Math.round(a.swing * 100)}
            min={0}
            max={60}
            format={(v) => `${v}%`}
            testId="arp-swing-slider"
            onChange={(v) => onUpdateArp({ swing: v / 100 })}
          />
          <FlatSlider
            label="VEL"
            value={a.velocity}
            min={1}
            max={127}
            testId="arp-vel-slider"
            onChange={(v) => onUpdateArp({ velocity: v })}
          />
          <FlatSlider
            label="VEL RND"
            value={a.velRnd}
            min={0}
            max={50}
            format={(v) => `±${v}`}
            testId="arp-vel-rnd-slider"
            onChange={(v) => onUpdateArp({ velRnd: v })}
          />
          <FlatSlider
            label="GATE RND"
            value={a.gateRndPct}
            min={0}
            max={30}
            format={(v) => `±${v}%`}
            testId="arp-gate-rnd-slider"
            onChange={(v) => onUpdateArp({ gateRndPct: v })}
          />
          <FlatSlider
            label="TIME RND"
            value={a.timeRndMs}
            min={0}
            max={25}
            format={(v) => `±${v}ms`}
            testId="arp-time-rnd-slider"
            onChange={(v) => onUpdateArp({ timeRndMs: v })}
          />
          <FlatSlider
            label="PROB"
            value={a.probability}
            min={10}
            max={100}
            format={(v) => `${v}%`}
            testId="arp-prob-slider"
            onChange={(v) => onUpdateArp({ probability: v })}
          />
        </section>

        {/* Built-in 1-octave input trigger keys + live sequence & flash */}
        <section className="flex-1 min-h-[140px] hw-panel p-[6px] flex flex-col gap-[6px]">
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-[6px] px-[2px] text-[10px]">
            <span className="text-[var(--c-muted)]">
              НОТЫ:{' '}
              <span className="text-[var(--c-fg)]">
                {arpActiveNotes.length > 0 ? arpActiveNotes.map(noteName).join(' ') : '—'}
              </span>
            </span>
            <div className="flex items-center gap-[6px]">
              <span
                data-testid="arp-now-note"
                className={`px-[8px] py-[2px] rounded-[var(--r-control)] border font-bold ${
                  arpPulse.on && arpPulse.note !== null && !arpPulse.skipped
                    ? 'bg-[var(--c-fg-bright)] text-[var(--c-accent-fg)] border-[var(--c-fg-bright)]'
                    : arpPulse.on && arpPulse.skipped
                      ? 'hw-well text-[var(--c-dim)]'
                      : 'hw-well text-[var(--c-well-muted)]'
                }`}
              >
                {arpPulse.on && arpPulse.skipped
                  ? 'SKIP'
                  : arpPulse.on && arpPulse.note !== null
                    ? `${noteName(arpPulse.note)} V${arpPulse.velocity}`
                    : 'NOW: —'}
              </span>
              {/* Live velocity bar */}
              <div className="w-[64px] h-[10px] hw-well overflow-hidden">
                <div
                  style={{
                    width:
                      arpPulse.on && !arpPulse.skipped
                        ? `${Math.round((arpPulse.velocity / 127) * 100)}%`
                        : '0%',
                  }}
                  className="h-full bg-[var(--c-accent)]"
                />
              </div>
            </div>
          </div>

          {/* Live Arp Sequence Step Strip */}
          {sequence.length > 0 && (
            <div
              data-testid="arp-seq-strip"
              className="shrink-0 flex items-center gap-[3px] overflow-x-auto no-scrollbar"
            >
              {sequence.slice(0, 16).map((n, idx) => {
                const isNow =
                  arpPulse.on &&
                  !arpPulse.skipped &&
                  (a.pattern === 'random'
                    ? arpPulse.note === n
                    : sequence.length > 0 && arpPulse.seqIndex % sequence.length === idx);
                return (
                  <span
                    key={`${idx}-${n}`}
                    className={`h-[22px] min-w-[34px] px-[5px] rounded-[var(--r-control)] border text-[10px] font-bold flex items-center justify-center shrink-0 ${
                      isNow
                        ? 'bg-[var(--c-fg-bright)] text-[var(--c-accent-fg)] border-[var(--c-fg-bright)]'
                        : 'hw-well text-[var(--c-well-muted)]'
                    }`}
                  >
                    {noteName(n)}
                  </span>
                );
              })}
            </div>
          )}

          <div className="touch-surface flex-1 grid grid-cols-[repeat(13,minmax(0,1fr))] gap-[3px]">
            {MINI_NOTES.map((note) => {
              const held = arpActiveNotes.includes(note);
              const isFlashing = activePitchClass === note % 12;
              const isSharp = noteName(note).includes('#');
              return (
                <button
                  key={note}
                  type="button"
                  data-note={note}
                  data-held={held ? 'true' : 'false'}
                  data-flashing={isFlashing ? 'true' : 'false'}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTriggerArpKeyDown(note);
                  }}
                  onPointerUp={() => {
                    if (!a.latch) onTriggerArpKeyUp(note);
                  }}
                  onPointerCancel={() => {
                    if (!a.latch) onTriggerArpKeyUp(note);
                  }}
                  onPointerLeave={() => {
                    if (!a.latch && held) onTriggerArpKeyUp(note);
                  }}
                  className={`rounded-[var(--r-control)] border flex flex-col items-center justify-between pt-[5px] pb-[6px] text-[8px] sm:text-[10px] font-semibold cursor-pointer ${
                    isFlashing
                      ? 'bg-[var(--c-fg-bright)] text-[var(--c-accent-fg)] border-[var(--c-fg-bright)]'
                      : held
                        ? 'hw-pad-held text-[var(--c-fg-bright)]'
                        : isSharp
                          ? 'bg-[var(--c-surface-track)] text-[var(--c-muted)] border-[var(--c-line-subtle)]'
                          : 'bg-[var(--c-surface)] text-[var(--c-fg)] border-[var(--c-line)]'
                  }`}
                >
                  <span
                    className={`w-[12px] h-[3px] rounded-[1px] ${
                      isFlashing
                        ? 'bg-[var(--c-accent)]'
                        : held
                          ? 'hw-led-on'
                          : 'hw-led-off'
                    }`}
                  />
                  <span>{noteName(note).replace(/\d+$/, '')}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
