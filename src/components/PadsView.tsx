import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { computePadNote } from '../midi/keyboardLayout';
import type { MidiPreset } from '../midi/presets';
import { computeVelocityFromY, noteName, resolveChannel } from '../midi/protocol';

interface PadsViewProps {
  preset: MidiPreset;
  activeNotes: Set<number>;
  repeatPulseNotes: Set<number>;
  onChangeBaseNote: (baseNote: number) => void;
  onToggleNoteRepeat: () => void;
  onNotePress: (pointerId: number, channel: number, note: number, velocity: number) => void;
  onNoteMove: (pointerId: number, channel: number, note: number | null, velocity: number) => void;
  onNoteRelease: (pointerId: number) => void;
}

const ROWS = 4;
const COLS = 4;
const GRID_GAP_PX = 4;
const MIN_PAD_BASE = 0;
const MAX_PAD_BASE = 112;

interface PadHit {
  note: number;
  normY: number;
}

function hitTestPadGrid(
  rect: DOMRect,
  clientX: number,
  clientY: number,
  baseNote: number
): PadHit | null {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) {
    return null;
  }
  const cellW = (rect.width - GRID_GAP_PX * (COLS - 1)) / COLS;
  const cellH = (rect.height - GRID_GAP_PX * (ROWS - 1)) / ROWS;
  if (cellW <= 0 || cellH <= 0) return null;

  const col = Math.floor(x / (cellW + GRID_GAP_PX));
  const row = Math.floor(y / (cellH + GRID_GAP_PX));
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) {
    return null;
  }

  const localX = x - col * (cellW + GRID_GAP_PX);
  const localY = y - row * (cellH + GRID_GAP_PX);
  if (localX > cellW || localY > cellH) {
    return null;
  }

  return {
    note: computePadNote(baseNote, row, col),
    normY: Math.max(0, Math.min(1, localY / cellH)),
  };
}

export function PadsView({
  preset,
  activeNotes,
  repeatPulseNotes,
  onChangeBaseNote,
  onToggleNoteRepeat,
  onNotePress,
  onNoteMove,
  onNoteRelease,
}: PadsViewProps) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const [pressedPads, setPressedPads] = useState<Set<number>>(() => new Set());
  const padChannel = resolveChannel(preset.pads.channel, preset.globalChannel);

  const pointerToNoteRef = useRef<Map<number, number>>(new Map());

  const syncPressedPads = useCallback(() => {
    setPressedPads(new Set(pointerToNoteRef.current.values()));
  }, []);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = gridRef.current;
      if (!el) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      activePointersRef.current.add(e.pointerId);

      const hit = hitTestPadGrid(el.getBoundingClientRect(), e.clientX, e.clientY, preset.pads.baseNote);
      if (!hit) return;

      const vel = computeVelocityFromY(hit.normY, preset.pads.velocityMode, preset.pads.fixedVelocity);
      pointerToNoteRef.current.set(e.pointerId, hit.note);
      onNotePress(e.pointerId, padChannel, hit.note, vel);
      syncPressedPads();
    },
    [onNotePress, padChannel, preset.pads.baseNote, preset.pads.fixedVelocity, preset.pads.velocityMode, syncPressedPads]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      const el = gridRef.current;
      if (!el) return;
      e.preventDefault();

      const hit = hitTestPadGrid(el.getBoundingClientRect(), e.clientX, e.clientY, preset.pads.baseNote);
      if (!hit) {
        if (pointerToNoteRef.current.has(e.pointerId)) {
          pointerToNoteRef.current.delete(e.pointerId);
          onNoteMove(e.pointerId, padChannel, null, 0);
          syncPressedPads();
        }
        return;
      }

      const prevNote = pointerToNoteRef.current.get(e.pointerId);
      if (prevNote === hit.note) return;

      const vel = computeVelocityFromY(hit.normY, preset.pads.velocityMode, preset.pads.fixedVelocity);
      pointerToNoteRef.current.set(e.pointerId, hit.note);
      onNoteMove(e.pointerId, padChannel, hit.note, vel);
      syncPressedPads();
    },
    [onNoteMove, padChannel, preset.pads.baseNote, preset.pads.fixedVelocity, preset.pads.velocityMode, syncPressedPads]
  );

  const handlePointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId) && !pointerToNoteRef.current.has(e.pointerId)) {
        return;
      }
      activePointersRef.current.delete(e.pointerId);
      pointerToNoteRef.current.delete(e.pointerId);
      onNoteRelease(e.pointerId);
      syncPressedPads();
    },
    [onNoteRelease, syncPressedPads]
  );

  const cells: { row: number; col: number; note: number; label: string }[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const note = computePadNote(preset.pads.baseNote, row, col);
      cells.push({
        row,
        col,
        note,
        label: noteName(note),
      });
    }
  }

  const maxPadNote = Math.min(127, preset.pads.baseNote + 15);

  return (
    <div className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]">
      <div className="h-[32px] shrink-0 flex items-center justify-between gap-[6px]">
        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            disabled={preset.pads.baseNote <= MIN_PAD_BASE}
            onClick={() => onChangeBaseNote(Math.max(MIN_PAD_BASE, preset.pads.baseNote - 12))}
            className="h-[32px] px-[12px] text-[11px] font-semibold hw-btn cursor-pointer"
          >
            OCT-
          </button>
          <span
            data-testid="pads-range"
            className="h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap"
          >
            {noteName(preset.pads.baseNote)}–{noteName(maxPadNote)}
          </span>
          <button
            type="button"
            disabled={preset.pads.baseNote >= MAX_PAD_BASE}
            onClick={() => onChangeBaseNote(Math.min(MAX_PAD_BASE, preset.pads.baseNote + 12))}
            className="h-[32px] px-[12px] text-[11px] font-semibold hw-btn cursor-pointer"
          >
            OCT+
          </button>
        </div>

        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            aria-pressed={preset.arp.noteRepeat}
            onClick={onToggleNoteRepeat}
            className={`h-[32px] px-[10px] text-[11px] font-bold flex items-center gap-[6px] whitespace-nowrap cursor-pointer ${
              preset.arp.noteRepeat ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block w-[5px] h-[5px] rounded-[var(--r-led)] ${
                preset.arp.noteRepeat ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
              }`}
            />
            RPT {preset.arp.division}
          </button>
          <span className="h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
            CH {padChannel}
          </span>
        </div>
      </div>

      <div
        ref={gridRef}
        data-testid="pads-grid"
        data-channel={padChannel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        className="touch-surface flex-1 min-h-0 w-full grid grid-cols-4 grid-rows-4 gap-[4px] sm:gap-[6px]"
      >
        {cells.map((cell) => {
          const isHeld = pressedPads.has(cell.note) || activeNotes.has(cell.note);
          const isRepeatPulse = preset.arp.noteRepeat && repeatPulseNotes.has(cell.note);
          const isRepeatModeHeld = preset.arp.noteRepeat && isHeld;
          const padClass = isRepeatModeHeld
            ? isRepeatPulse
              ? 'hw-pad-repeat-hit'
              : 'hw-pad-repeat-wait'
            : isHeld
              ? 'hw-pad-held'
              : 'hw-pad-idle';
          const ledClass = isRepeatModeHeld
            ? isRepeatPulse
              ? 'hw-led-on'
              : 'bg-[var(--c-amber-border)]'
            : isHeld
              ? 'hw-led-on'
              : 'hw-led-off';

          return (
            <button
              key={`${cell.row}-${cell.col}`}
              type="button"
              tabIndex={0}
              data-note={cell.note}
              data-active={isHeld ? 'true' : 'false'}
              data-pulse={isRepeatPulse ? 'true' : 'false'}
              aria-label={`Пэд ${cell.label}, нота ${cell.note}`}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                  e.preventDefault();
                  const keyPointerId = 900000 + cell.note;
                  pointerToNoteRef.current.set(keyPointerId, cell.note);
                  onNotePress(keyPointerId, padChannel, cell.note, preset.pads.fixedVelocity);
                  syncPressedPads();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  const keyPointerId = 900000 + cell.note;
                  pointerToNoteRef.current.delete(keyPointerId);
                  onNoteRelease(keyPointerId);
                  syncPressedPads();
                }
              }}
              className={`relative h-full w-full p-[7px] [@media(max-height:460px)]:p-[6px] sm:p-[12px] flex flex-col justify-between items-start text-left cursor-pointer ${padClass}`}
            >
              {/* Top row: Note number + subtle recessed LED strip */}
              <div className="pointer-events-none w-full flex items-center justify-between gap-[6px]">
                <span
                  className={`font-data text-[10px] sm:text-[11px] font-normal ${
                    isHeld ? 'text-[var(--c-accent)]' : 'text-[var(--c-muted)]'
                  }`}
                >
                  {cell.note}
                </span>
                <div className={`h-[3px] sm:h-[4px] flex-1 max-w-[44px] sm:max-w-[56px] rounded-[var(--r-led)] ${ledClass}`} />
              </div>

              {/* Bottom row: Silkscreen note label */}
              <div className="pointer-events-none w-full flex items-end justify-between">
                <span
                  className={`text-[18px] [@media(max-height:460px)]:text-[18px] sm:text-[26px] font-bold leading-none tracking-[0.02em] ${
                    isHeld ? 'text-[var(--c-fg-bright)]' : 'text-[var(--c-fg)]'
                  }`}
                >
                  {cell.label}
                </span>
                {isRepeatModeHeld && (
                  <span
                    className={`w-[6px] h-[6px] rounded-[var(--r-led)] ${
                      isRepeatPulse ? 'hw-led-amber' : 'bg-[var(--c-amber-border)] opacity-50'
                    }`}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
