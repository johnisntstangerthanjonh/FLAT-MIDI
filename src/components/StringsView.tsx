import { useCallback, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { MidiPreset, StringsPreset } from '../midi/presets';
import { noteName, resolveChannel } from '../midi/protocol';
import { STRING_TUNINGS, getTuning, stringFretNote } from '../midi/strings';

interface StringsViewProps {
  preset: MidiPreset;
  onUpdateStrings: (patch: Partial<StringsPreset>) => void;
  onNotePress: (pointerId: number, channel: number, note: number, velocity: number) => void;
  onNoteMove: (pointerId: number, channel: number, note: number | null, velocity: number) => void;
  onNoteRelease: (pointerId: number) => void;
}

const VISIBLE_FRETS = 8; // open + 7 frets

export function StringsView({
  preset,
  onUpdateStrings,
  onNotePress,
  onNoteMove,
  onNoteRelease,
}: StringsViewProps) {
  const s = preset.strings;
  const tuning = useMemo(() => getTuning(s.tuningId), [s.tuningId]);
  const channel = resolveChannel(s.channel, preset.globalChannel);
  const stringCount = tuning.openNotes.length;

  const boardRef = useRef<HTMLDivElement | null>(null);
  const strumRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { type: 'fret' | 'strum'; note: number; row: number }>>(new Map());
  const [activeNotes, setActiveNotes] = useState<Set<number>>(() => new Set());
  const [heldFrets, setHeldFrets] = useState<Map<number, number>>(() => new Map());

  const syncVisuals = useCallback(() => {
    const notes = new Set<number>();
    const frets = new Map<number, number>();
    activePointersRef.current.forEach((entry) => {
      notes.add(entry.note);
      if (entry.type === 'fret') {
        frets.set(entry.row, entry.note);
      }
    });
    setActiveNotes(notes);
    setHeldFrets(frets);
  }, []);

  const hitFret = useCallback(
    (clientX: number, clientY: number) => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
      const row = Math.min(stringCount - 1, Math.max(0, Math.floor((y / rect.height) * stringCount)));
      const col = Math.min(VISIBLE_FRETS - 1, Math.max(0, Math.floor((x / rect.width) * VISIBLE_FRETS)));
      const fret = col === 0 ? 0 : s.startFret + col;
      const note = stringFretNote(tuning.openNotes[row], fret);
      return { row, note };
    },
    [s.startFret, stringCount, tuning.openNotes]
  );

  const hitStrum = useCallback(
    (clientX: number, clientY: number) => {
      const el = strumRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
      const row = Math.min(stringCount - 1, Math.max(0, Math.floor((y / rect.height) * stringCount)));
      // Play held fret on this string if any, else open string
      let note = stringFretNote(tuning.openNotes[row], s.startFret);
      activePointersRef.current.forEach((entry) => {
        if (entry.type === 'fret' && entry.row === row) {
          note = entry.note;
        }
      });
      return { row, note };
    },
    [s.startFret, stringCount, tuning.openNotes]
  );

  const handleBoardDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = boardRef.current;
    if (!el) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture
    }
    const hit = hitFret(e.clientX, e.clientY);
    if (!hit) return;
    activePointersRef.current.set(e.pointerId, { type: 'fret', ...hit });
    onNotePress(e.pointerId, channel, hit.note, s.velocity);
    syncVisuals();
  };

  const handleBoardMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev || prev.type !== 'fret') return;
    e.preventDefault();
    const hit = hitFret(e.clientX, e.clientY);
    if (!hit) {
      activePointersRef.current.delete(e.pointerId);
      onNoteMove(e.pointerId, channel, null, 0);
      syncVisuals();
      return;
    }
    if (hit.note === prev.note) return;
    activePointersRef.current.set(e.pointerId, { type: 'fret', ...hit });
    onNoteMove(e.pointerId, channel, hit.note, s.velocity);
    syncVisuals();
  };

  const handleStrumDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = strumRef.current;
    if (!el) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore unsupported capture
    }
    const hit = hitStrum(e.clientX, e.clientY);
    if (!hit) return;
    activePointersRef.current.set(e.pointerId, { type: 'strum', ...hit });
    onNotePress(e.pointerId + 500000, channel, hit.note, s.velocity);
    syncVisuals();
  };

  const handleStrumMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev || prev.type !== 'strum') return;
    e.preventDefault();
    const hit = hitStrum(e.clientX, e.clientY);
    if (!hit) {
      activePointersRef.current.delete(e.pointerId);
      onNoteMove(e.pointerId + 500000, channel, null, 0);
      syncVisuals();
      return;
    }
    if (hit.row === prev.row) return;
    activePointersRef.current.set(e.pointerId, { type: 'strum', ...hit });
    onNoteMove(e.pointerId + 500000, channel, hit.note, s.velocity);
    syncVisuals();
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLDivElement>, isStrum: boolean) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);
    onNoteRelease(isStrum ? e.pointerId + 500000 : e.pointerId);
    syncVisuals();
  };

  return (
    <div
      data-testid="strings-view"
      className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-[6px]">
        <div className="flex items-center gap-[4px]">
          <select
            aria-label="Строй струн"
            value={s.tuningId}
            onChange={(e) => onUpdateStrings({ tuningId: e.target.value })}
            className="h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[11px] font-semibold"
          >
            {STRING_TUNINGS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={s.startFret <= 0}
            onClick={() => onUpdateStrings({ startFret: Math.max(0, s.startFret - 1) })}
            className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer"
          >
            FRET-
          </button>
          <span className="h-[32px] px-[8px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
            {s.startFret + 1}–{s.startFret + VISIBLE_FRETS - 1}
          </span>
          <button
            type="button"
            disabled={s.startFret >= 12}
            onClick={() => onUpdateStrings({ startFret: Math.min(12, s.startFret + 1) })}
            className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer"
          >
            FRET+
          </button>
        </div>

        <span className="h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
          CH {channel}
        </span>
      </div>

      <div className="flex-1 min-h-0 flex gap-[6px]">
        {/* Fretboard */}
        <div
          ref={boardRef}
          data-testid="strings-board"
          onPointerDown={handleBoardDown}
          onPointerMove={handleBoardMove}
          onPointerUp={(e) => handlePointerEnd(e, false)}
          onPointerCancel={(e) => handlePointerEnd(e, false)}
          onLostPointerCapture={(e) => handlePointerEnd(e, false)}
          onContextMenu={(e) => e.preventDefault()}
          className="touch-surface flex-1 min-w-0 hw-panel grid gap-[3px] p-[4px]"
          style={{
            gridTemplateRows: `repeat(${stringCount}, minmax(0, 1fr))`,
          }}
        >
          {tuning.openNotes.map((openNote, row) => (
            <div
              key={row}
              className="grid gap-[3px]"
              style={{
                gridTemplateColumns: `repeat(${VISIBLE_FRETS}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: VISIBLE_FRETS }, (_, col) => {
                const fret = col === 0 ? 0 : s.startFret + col;
                const note = stringFretNote(openNote, fret);
                const isActive = activeNotes.has(note) || heldFrets.get(row) === note;
                return (
                  <div
                    key={col}
                    data-note={note}
                    className={`pointer-events-none relative flex items-center justify-center text-[10px] sm:text-[12px] font-semibold rounded-[var(--r-control)] ${
                      isActive
                        ? 'hw-pad-held text-[var(--c-fg-bright)]'
                        : col === 0
                          ? 'bg-[var(--c-surface-hover)] text-[var(--c-fg)] border border-[var(--c-line-strong)]'
                          : 'bg-[var(--c-surface-alt)] text-[var(--c-muted)] border border-[var(--c-line)]'
                    }`}
                  >
                    <span>{noteName(note)}</span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        {/* Dedicated Strum Strip */}
        <div
          ref={strumRef}
          data-testid="strings-strum"
          aria-label="Зона струмминга"
          onPointerDown={handleStrumDown}
          onPointerMove={handleStrumMove}
          onPointerUp={(e) => handlePointerEnd(e, true)}
          onPointerCancel={(e) => handlePointerEnd(e, true)}
          onLostPointerCapture={(e) => handlePointerEnd(e, true)}
          onContextMenu={(e) => e.preventDefault()}
          className="touch-surface w-[68px] sm:w-[96px] shrink-0 hw-panel grid gap-[3px] p-[4px] cursor-ns-resize"
          style={{
            gridTemplateRows: `repeat(${stringCount}, minmax(0, 1fr))`,
          }}
        >
          {tuning.openNotes.map((openNote, row) => {
            const held = heldFrets.get(row);
            const displayNote = held ?? stringFretNote(openNote, s.startFret);
            const isActive = activeNotes.has(displayNote);
            return (
              <div
                key={row}
                className={`pointer-events-none flex items-center justify-center gap-[5px] text-[10px] sm:text-[11px] font-bold rounded-[var(--r-control)] ${
                  isActive
                    ? 'hw-pad-held text-[var(--c-fg-bright)]'
                    : 'bg-[var(--c-surface-alt)] text-[var(--c-fg)] border border-[var(--c-line-mid)]'
                }`}
              >
                <span
                  className={`w-[5px] h-[5px] rounded-[var(--r-led)] ${
                    isActive ? 'hw-led-on' : 'hw-led-off'
                  }`}
                />
                {noteName(displayNote)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
