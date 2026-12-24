import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  NOTE_LABELS,
  SCALE_LABELS,
  buildChordPads,
  computeStrumDelayMs,
  type ChordQuality,
  type ScaleId,
} from '../midi/chords';
import type { ChordsPreset, MidiPreset } from '../midi/presets';
import { resolveChannel } from '../midi/protocol';
import { FlatSlider } from './FlatSlider';

interface ChordsViewProps {
  preset: MidiPreset;
  onUpdateChords: (patch: Partial<ChordsPreset>) => void;
  onChordNoteOn: (pointerKey: number, channel: number, note: number, velocity: number) => void;
  onChordNoteOff: (pointerKey: number) => void;
}

const SCALE_KEYS: ScaleId[] = [
  'major',
  'minor',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'locrian',
];

const QUALITY_OPTIONS: { id: ChordQuality; label: string }[] = [
  { id: 'triad', label: 'TRIAD' },
  { id: '7th', label: '7TH' },
  { id: 'maj7', label: 'MAJ7' },
  { id: 'sus4', label: 'SUS4' },
  { id: 'add9', label: 'ADD9' },
  { id: 'power', label: 'PWR' },
];

export function ChordsView({
  preset,
  onUpdateChords,
  onChordNoteOn,
  onChordNoteOff,
}: ChordsViewProps) {
  const c = preset.chords;
  const channel = resolveChannel(c.channel, preset.globalChannel);
  const pads = useMemo(
    () => buildChordPads(c.root, c.scale, c.octave, c.quality, c.inversion),
    [c.root, c.scale, c.octave, c.quality, c.inversion]
  );

  const [pressedPads, setPressedPads] = useState<Set<number>>(() => new Set());
  const [soundingNotes, setSoundingNotes] = useState<Set<number>>(() => new Set());
  const [strumOpen, setStrumOpen] = useState(false);
  const strumHoldTimerRef = useRef<number | null>(null);
  const strumHoldTriggeredRef = useRef(false);
  const timersRef = useRef<Map<number, number[]>>(new Map());
  const keysByPointerRef = useRef<Map<number, number[]>>(new Map());
  const activeChordNotesRef = useRef<Map<number, number[]>>(new Map());

  const syncSoundingNotes = useCallback(() => {
    const next = new Set<number>();
    activeChordNotesRef.current.forEach((arr) => {
      for (const n of arr) next.add(n);
    });
    setSoundingNotes(next);
  }, []);

  const clearPointerChord = useCallback(
    (pointerId: number) => {
      const timers = timersRef.current.get(pointerId);
      if (timers) {
        for (const id of timers) window.clearTimeout(id);
        timersRef.current.delete(pointerId);
      }
      const noteKeys = keysByPointerRef.current.get(pointerId);
      if (noteKeys) {
        for (const nk of noteKeys) {
          onChordNoteOff(nk);
        }
        keysByPointerRef.current.delete(pointerId);
      }
      if (activeChordNotesRef.current.has(pointerId)) {
        activeChordNotesRef.current.delete(pointerId);
        syncSoundingNotes();
      }
    },
    [onChordNoteOff, syncSoundingNotes]
  );

  useEffect(() => {
    const timersMap = timersRef.current;
    const keysMap = keysByPointerRef.current;
    return () => {
      timersMap.forEach((timers) => {
        for (const id of timers) window.clearTimeout(id);
      });
      timersMap.clear();
      keysMap.forEach((noteKeys) => {
        for (const nk of noteKeys) onChordNoteOff(nk);
      });
      keysMap.clear();
    };
  }, [onChordNoteOff]);

  const handlePadDown = (padIndex: number, notes: number[], e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const pid = e.pointerId;
    clearPointerChord(pid);

    const noteKeys: number[] = [];
    const timers: number[] = [];
    const firedNotes: number[] = [];
    activeChordNotesRef.current.set(pid, firedNotes);

    notes.forEach((note, i) => {
      const nk = 600000 + pid * 16 + i;
      noteKeys.push(nk);
      const delay = computeStrumDelayMs(i, c.strumMs, c.strumRndMs);
      if (delay <= 0) {
        onChordNoteOn(nk, channel, note, c.velocity);
        firedNotes.push(note);
      } else {
        const tid = window.setTimeout(() => {
          onChordNoteOn(nk, channel, note, c.velocity);
          firedNotes.push(note);
          syncSoundingNotes();
        }, delay);
        timers.push(tid);
      }
    });
    syncSoundingNotes();

    keysByPointerRef.current.set(pid, noteKeys);
    timersRef.current.set(pid, timers);
    setPressedPads((prev) => {
      const next = new Set(prev);
      next.add(padIndex);
      return next;
    });
  };

  const handlePadUp = (padIndex: number, e: ReactPointerEvent<HTMLButtonElement>) => {
    clearPointerChord(e.pointerId);
    setPressedPads((prev) => {
      const next = new Set(prev);
      next.delete(padIndex);
      return next;
    });
  };

  return (
    <div
      data-testid="chords-view"
      className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]"
    >
      {/* Controls Bar */}
      <div className="shrink-0 flex flex-wrap items-center gap-[4px]">
        <select
          aria-label="Тоника аккордов"
          value={c.root}
          onChange={(e) => onUpdateChords({ root: Number(e.target.value) })}
          className="h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[11px] font-semibold"
        >
          {NOTE_LABELS.map((name, idx) => (
            <option key={name} value={idx}>
              {name}
            </option>
          ))}
        </select>

        <select
          aria-label="Лад аккордов"
          value={c.scale}
          onChange={(e) => onUpdateChords({ scale: e.target.value as ScaleId })}
          className="h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[11px] font-semibold"
        >
          {SCALE_KEYS.map((id) => (
            <option key={id} value={id}>
              {SCALE_LABELS[id]}
            </option>
          ))}
        </select>

        <select
          aria-label="Тип аккорда"
          value={c.quality}
          onChange={(e) => onUpdateChords({ quality: e.target.value as ChordQuality })}
          className="h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[11px] font-semibold"
        >
          {QUALITY_OPTIONS.map((q) => (
            <option key={q.id} value={q.id}>
              {q.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-[2px]">
          <button
            type="button"
            disabled={c.octave <= 1}
            onClick={() => onUpdateChords({ octave: Math.max(1, c.octave - 1) })}
            className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer"
          >
            OCT-
          </button>
          <span className="h-[32px] px-[8px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
            C{c.octave}
          </span>
          <button
            type="button"
            disabled={c.octave >= 6}
            onClick={() => onUpdateChords({ octave: Math.min(6, c.octave + 1) })}
            className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer"
          >
            OCT+
          </button>
        </div>

        <button
          type="button"
          onClick={() => onUpdateChords({ inversion: (c.inversion + 1) % 3 })}
          className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer whitespace-nowrap"
        >
          INV {c.inversion}
        </button>

        <div className="flex items-center">
          <button
            type="button"
            data-testid="strum-btn"
            aria-expanded={strumOpen}
            onPointerDown={() => {
              strumHoldTriggeredRef.current = false;
              if (strumHoldTimerRef.current !== null) {
                window.clearTimeout(strumHoldTimerRef.current);
              }
              strumHoldTimerRef.current = window.setTimeout(() => {
                strumHoldTriggeredRef.current = true;
                setStrumOpen(true);
              }, 300);
            }}
            onPointerUp={() => {
              if (strumHoldTimerRef.current !== null) {
                window.clearTimeout(strumHoldTimerRef.current);
                strumHoldTimerRef.current = null;
              }
              if (!strumHoldTriggeredRef.current) {
                if (strumOpen) {
                  setStrumOpen(false);
                } else {
                  onUpdateChords({
                    strumMs:
                      c.strumMs === 0 ? 18 : c.strumMs === 18 ? 40 : c.strumMs === 40 ? 70 : 0,
                  });
                }
              }
            }}
            onPointerCancel={() => {
              if (strumHoldTimerRef.current !== null) {
                window.clearTimeout(strumHoldTimerRef.current);
                strumHoldTimerRef.current = null;
              }
            }}
            onPointerLeave={() => {
              if (strumHoldTimerRef.current !== null) {
                window.clearTimeout(strumHoldTimerRef.current);
                strumHoldTimerRef.current = null;
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              setStrumOpen((prev) => !prev);
            }}
            className={`h-[32px] px-[8px] text-[11px] font-semibold cursor-pointer whitespace-nowrap rounded-r-none ${
              c.strumMs > 0 || c.strumRndMs > 0 || strumOpen
                ? 'bg-[var(--c-accent-surface)] border border-[var(--c-accent)] text-[var(--c-accent)] rounded-[var(--r-control)]'
                : 'hw-btn'
            }`}
          >
            STRUM {c.strumMs}ms{c.strumRndMs > 0 ? ` ±${c.strumRndMs}` : ''}
          </button>
          <button
            type="button"
            data-testid="strum-drawer-toggle"
            aria-label="Настройки strum"
            aria-expanded={strumOpen}
            onClick={() => setStrumOpen((prev) => !prev)}
            className={`h-[32px] px-[7px] text-[10px] font-bold cursor-pointer rounded-l-none ${
              strumOpen
                ? 'hw-btn-active border-l-0'
                : c.strumMs > 0 || c.strumRndMs > 0
                  ? 'bg-[var(--c-accent-surface)] border border-l-0 border-[var(--c-accent)] text-[var(--c-accent)] rounded-[var(--r-control)]'
                  : 'hw-btn border-l-0'
            }`}
          >
            {strumOpen ? '▲' : '▼'}
          </button>
        </div>

        <span className="h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap ml-auto">
          CH {channel}
        </span>
      </div>

      {/* Expandable Strum Fader & Randomizer Drawer */}
      {strumOpen && (
        <div
          data-testid="strum-drawer"
          className="shrink-0 hw-panel border-[var(--c-accent)]/60 p-[8px] grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-[8px] items-end"
        >
          <FlatSlider
            label="STRUM TIME (MS)"
            value={c.strumMs}
            min={0}
            max={150}
            format={(v) => `${v}ms`}
            testId="strum-time-slider"
            onChange={(val) => onUpdateChords({ strumMs: val })}
          />
          <FlatSlider
            label="STRUM RANDOM (±MS)"
            value={c.strumRndMs}
            min={0}
            max={60}
            format={(v) => `±${v}ms`}
            testId="strum-rnd-slider"
            onChange={(val) => onUpdateChords({ strumRndMs: val })}
          />
          <button
            type="button"
            onClick={() => setStrumOpen(false)}
            className="h-[26px] px-[12px] hw-btn text-[11px] font-bold cursor-pointer whitespace-nowrap"
          >
            OK
          </button>
        </div>
      )}

      {/* 4x2 Diatonic Chord Pads */}
      <div className="touch-surface flex-1 min-h-0 grid grid-cols-2 sm:grid-cols-4 grid-rows-4 sm:grid-rows-2 gap-[6px]">
        {pads.map((pad) => {
          const isActive = pressedPads.has(pad.index);
          return (
            <button
              key={pad.index}
              type="button"
              data-testid={`chord-pad-${pad.index}`}
              aria-label={`Аккорд ${pad.symbol} (${pad.noteLabels.join(' ')})`}
              onPointerDown={(e) => handlePadDown(pad.index, pad.notes, e)}
              onPointerUp={(e) => handlePadUp(pad.index, e)}
              onPointerCancel={(e) => handlePadUp(pad.index, e)}
              onPointerLeave={(e) => {
                if (keysByPointerRef.current.has(e.pointerId)) {
                  handlePadUp(pad.index, e);
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`p-[8px] [@media(max-height:460px)]:p-[7px] sm:p-[12px] flex flex-col justify-between items-start text-left cursor-pointer ${
                isActive ? 'hw-pad-held' : 'hw-pad-idle'
              }`}
            >
              <div className="pointer-events-none w-full flex items-center justify-between text-[10px] sm:text-[11px]">
                <span className={`font-semibold ${isActive ? 'text-[var(--c-accent)]' : 'text-[var(--c-muted)]'}`}>
                  {pad.roman}
                </span>
                <div className="flex items-center gap-[5px]">
                  <div
                    className={`h-[3px] sm:h-[4px] w-[24px] sm:w-[28px] rounded-[1px] ${
                      isActive ? 'hw-led-on' : 'hw-led-off'
                    }`}
                  />
                  <span className="text-[var(--c-muted)]">{pad.notes.length}N</span>
                </div>
              </div>
              <div
                className={`pointer-events-none text-[22px] [@media(max-height:460px)]:text-[22px] sm:text-[32px] font-bold leading-none tracking-[0.01em] ${
                  isActive ? 'text-[var(--c-fg-bright)]' : 'text-[var(--c-fg)]'
                }`}
              >
                {pad.symbol}
              </div>
              <div className="pointer-events-none flex flex-wrap gap-[3px] sm:gap-[4px] w-full">
                {pad.notes.map((n, ni) => {
                  const noteLit = isActive && soundingNotes.has(n);
                  return (
                    <span
                      key={`${ni}-${n}`}
                      className={`px-[5px] sm:px-[6px] py-[1px] sm:py-[2px] text-[9px] sm:text-[11px] font-bold rounded-[var(--r-control)] border ${
                        noteLit
                          ? 'bg-[var(--c-fg-bright)] text-[var(--c-accent-fg)] border-[var(--c-fg-bright)]'
                          : isActive
                            ? 'bg-[var(--c-accent-surface)] text-[var(--c-accent)] border-[var(--c-accent-soft)]'
                            : 'bg-[var(--c-surface-alt)] text-[var(--c-muted)] border-[var(--c-line)]'
                      }`}
                    >
                      {pad.noteLabels[ni]}
                    </span>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
