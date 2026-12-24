import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { MidiPreset } from '../midi/presets';
import { noteName } from '../midi/protocol';
import type { SequencerPreset } from '../midi/sequencer';
import { FlatSlider } from './FlatSlider';

export interface SeqFlashInfo {
  step: number;
  hits: Record<number, number>; // trackIdx -> actual velocity played
  skippedTracks: number[];
}

interface SequencerViewProps {
  preset: MidiPreset;
  isPlaying: boolean;
  currentStep: number;
  seqFlash: SeqFlashInfo | null;
  onTogglePlay: () => void;
  onUpdateBpm: (bpm: number) => void;
  onUpdateSequencer: (updater: (prev: SequencerPreset) => SequencerPreset) => void;
  onClearPattern: () => void;
}

type SeqEditMode = 'steps' | 'vel';

interface PointerPos {
  x: number;
  y: number;
}

interface PendingEdit {
  trackIdx: number;
  stepIdx: number;
  prevVal: boolean;
  nextVal: boolean;
  time: number;
}

export function SequencerView({
  preset,
  isPlaying,
  currentStep,
  seqFlash,
  onTogglePlay,
  onUpdateBpm,
  onUpdateSequencer,
  onClearPattern,
}: SequencerViewProps) {
  const seq = preset.sequencer;
  const [editMode, setEditMode] = useState<SeqEditMode>('steps');
  const [grooveOpen, setGrooveOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, PointerPos>>(new Map());
  const panAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const isPanningRef = useRef(false);

  const paintValueRef = useRef<boolean | null>(null);
  const pendingFirstEditRef = useRef<PendingEdit | null>(null);
  const velDragRef = useRef<{
    pointerId: number;
    trackIdx: number;
    stepIdx: number;
    startY: number;
    startVel: number;
  } | null>(null);

  const setStep = (trackIdx: number, stepIdx: number, val: boolean) => {
    onUpdateSequencer((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr, ti) =>
        ti === trackIdx
          ? {
              ...tr,
              steps: tr.steps.map((st, si) => (si === stepIdx ? val : st)),
            }
          : tr
      ),
    }));
  };

  const setStepVelocity = (trackIdx: number, stepIdx: number, vel: number) => {
    const clamped = Math.max(1, Math.min(127, Math.round(vel)));
    onUpdateSequencer((prev) => ({
      ...prev,
      tracks: prev.tracks.map((tr, ti) =>
        ti === trackIdx
          ? {
              ...tr,
              steps: tr.steps.map((st, si) => (si === stepIdx ? true : st)),
              velocities: tr.velocities.map((v, si) => (si === stepIdx ? clamped : v)),
            }
          : tr
      ),
    }));
  };

  const computeMidpoint = (map: Map<number, PointerPos>): { x: number; y: number } | null => {
    if (map.size < 2) return null;
    let sx = 0;
    let sy = 0;
    let count = 0;
    map.forEach((p) => {
      if (count < 2) {
        sx += p.x;
        sy += p.y;
        count += 1;
      }
    });
    return { x: sx / count, y: sy / count };
  };

  const handleContainerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size >= 2) {
      isPanningRef.current = true;
      paintValueRef.current = null;
      velDragRef.current = null;

      // Revert accidental provisional 1st-finger cell toggle if 2nd finger lands quickly
      const pending = pendingFirstEditRef.current;
      if (pending && performance.now() - pending.time < 120) {
        setStep(pending.trackIdx, pending.stepIdx, pending.prevVal);
      }
      pendingFirstEditRef.current = null;
      panAnchorRef.current = computeMidpoint(activePointersRef.current);
    }
  };

  const handleContainerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (isPanningRef.current && activePointersRef.current.size >= 2) {
      e.preventDefault();
      const mid = computeMidpoint(activePointersRef.current);
      const anchor = panAnchorRef.current;
      const scroller = scrollRef.current;
      if (mid && anchor && scroller) {
        const dx = mid.x - anchor.x;
        const dy = mid.y - anchor.y;
        scroller.scrollLeft -= dx;
        scroller.scrollTop -= dy;
      }
      panAnchorRef.current = mid;
      return;
    }

    if (velDragRef.current && velDragRef.current.pointerId === e.pointerId) {
      e.preventDefault();
      const drag = velDragRef.current;
      const deltaY = drag.startY - e.clientY;
      const nextVel = drag.startVel + Math.round(deltaY * 1.1);
      setStepVelocity(drag.trackIdx, drag.stepIdx, nextVel);
    }
  };

  const handleContainerPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (velDragRef.current?.pointerId === e.pointerId) {
      velDragRef.current = null;
    }
    if (activePointersRef.current.size < 2) {
      isPanningRef.current = false;
      panAnchorRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      paintValueRef.current = null;
      pendingFirstEditRef.current = null;
    }
  };

  const handleCellDown = (
    trackIdx: number,
    stepIdx: number,
    currentVal: boolean,
    currentVel: number,
    e: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (activePointersRef.current.size >= 1) {
      // Container capture hasn't seen this pointer yet (bubbles after), so >=1 means 2nd finger!
      return;
    }
    e.preventDefault();

    if (editMode === 'vel') {
      const rect = e.currentTarget.getBoundingClientRect();
      const normY = rect.height > 0 ? 1 - Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) : 0.75;
      const tapVel = currentVal ? currentVel : Math.max(1, Math.round(normY * 127));
      if (!currentVal) {
        setStepVelocity(trackIdx, stepIdx, tapVel);
      }
      velDragRef.current = {
        pointerId: e.pointerId,
        trackIdx,
        stepIdx,
        startY: e.clientY,
        startVel: tapVel,
      };
      return;
    }

    const nextVal = !currentVal;
    paintValueRef.current = nextVal;
    pendingFirstEditRef.current = {
      trackIdx,
      stepIdx,
      prevVal: currentVal,
      nextVal,
      time: performance.now(),
    };
    setStep(trackIdx, stepIdx, nextVal);
  };

  const handleCellEnter = (trackIdx: number, stepIdx: number) => {
    if (isPanningRef.current || activePointersRef.current.size >= 2) return;
    if (editMode === 'steps' && paintValueRef.current !== null) {
      setStep(trackIdx, stepIdx, paintValueRef.current);
    }
  };

  const feelActive = seq.swing > 0 || seq.timeRndMs > 0 || seq.velRnd > 0 || seq.probability < 100;

  return (
    <div
      data-testid="sequencer-view"
      className="h-full w-full p-[4px] sm:p-[6px] hw-chassis flex flex-col gap-[4px] sm:gap-[6px]"
    >
      {/* Transport & Timing Bar */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-[4px] sm:gap-[6px]">
        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            aria-pressed={isPlaying}
            data-testid="seq-play-btn"
            onClick={onTogglePlay}
            className={`h-[32px] px-[14px] text-[11px] font-bold flex items-center gap-[6px] cursor-pointer ${
              isPlaying ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-[6px] h-[6px] rounded-[var(--r-led)] ${
                isPlaying ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
              }`}
            />
            {isPlaying ? 'STOP' : 'PLAY'}
          </button>

          <button
            type="button"
            onClick={() => onUpdateBpm(Math.max(40, preset.bpm - 2))}
            className="h-[32px] w-[30px] hw-btn text-[12px] font-bold cursor-pointer"
          >
            -
          </button>
          <span className="h-[32px] px-[10px] hw-well flex items-center text-[11px] text-[var(--c-well-fg)] whitespace-nowrap">
            {preset.bpm} BPM
          </span>
          <button
            type="button"
            onClick={() => onUpdateBpm(Math.min(240, preset.bpm + 2))}
            className="h-[32px] w-[30px] hw-btn text-[12px] font-bold cursor-pointer"
          >
            +
          </button>
        </div>

        <div className="flex items-center gap-[4px] flex-wrap">
          <div className="flex items-center gap-[2px]">
            <button
              type="button"
              data-testid="seq-mode-steps"
              aria-pressed={editMode === 'steps'}
              onClick={() => setEditMode('steps')}
              className={`h-[32px] px-[9px] text-[11px] font-bold cursor-pointer ${
                editMode === 'steps' ? 'hw-btn-active' : 'hw-btn'
              }`}
            >
              STEPS
            </button>
            <button
              type="button"
              data-testid="seq-mode-vel"
              aria-pressed={editMode === 'vel'}
              onClick={() => setEditMode('vel')}
              className={`h-[32px] px-[9px] text-[11px] font-bold cursor-pointer ${
                editMode === 'vel' ? 'hw-btn-active' : 'hw-btn'
              }`}
            >
              VEL
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateSequencer((prev) => ({
                ...prev,
                length: prev.length === 16 ? 8 : 16,
              }))
            }
            className="h-[32px] px-[8px] hw-btn text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            LEN {seq.length}
          </button>

          <button
            type="button"
            data-testid="seq-groove-btn"
            aria-expanded={grooveOpen}
            onClick={() => setGrooveOpen((prev) => !prev)}
            className={`h-[32px] px-[9px] text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              grooveOpen
                ? 'hw-btn-active'
                : feelActive
                  ? 'bg-[var(--c-accent-surface)] border border-[var(--c-accent)] text-[var(--c-accent)] rounded-[var(--r-control)]'
                  : 'hw-btn'
            }`}
          >
            SWG {Math.round(seq.swing * 100)}% {grooveOpen ? '▲' : '▼'}
          </button>

          <button
            type="button"
            onClick={onClearPattern}
            className="h-[32px] px-[9px] hw-btn text-[11px] font-semibold cursor-pointer"
          >
            CLEAR
          </button>
        </div>
      </div>

      {/* Expandable Swing / Humanize Feel Bar */}
      {grooveOpen && (
        <div
          data-testid="seq-groove-drawer"
          className="shrink-0 hw-panel border-[var(--c-accent)]/60 p-[8px] grid grid-cols-2 sm:grid-cols-4 gap-[8px]"
        >
          <FlatSlider
            label="SWING"
            value={Math.round(seq.swing * 100)}
            min={0}
            max={60}
            format={(v) => `${v}%`}
            testId="seq-swing-slider"
            onChange={(v) => onUpdateSequencer((prev) => ({ ...prev, swing: v / 100 }))}
          />
          <FlatSlider
            label="TIME RND"
            value={seq.timeRndMs}
            min={0}
            max={25}
            format={(v) => `±${v}ms`}
            testId="seq-time-rnd-slider"
            onChange={(v) => onUpdateSequencer((prev) => ({ ...prev, timeRndMs: v }))}
          />
          <FlatSlider
            label="VEL RND"
            value={seq.velRnd}
            min={0}
            max={50}
            format={(v) => `±${v}`}
            testId="seq-vel-rnd-slider"
            onChange={(v) => onUpdateSequencer((prev) => ({ ...prev, velRnd: v }))}
          />
          <FlatSlider
            label="PROB"
            value={seq.probability}
            min={10}
            max={100}
            format={(v) => `${v}%`}
            testId="seq-prob-slider"
            onChange={(v) => onUpdateSequencer((prev) => ({ ...prev, probability: v }))}
          />
        </div>
      )}

      {/* 8 Tracks x 16 Steps Matrix (TR-808 style 4-step beat grouping) */}
      <div
        ref={scrollRef}
        data-testid="seq-scroll-container"
        onPointerDown={handleContainerPointerDown}
        onPointerMove={handleContainerPointerMove}
        onPointerUp={handleContainerPointerUp}
        onPointerCancel={handleContainerPointerUp}
        className="touch-surface flex-1 min-h-0 overflow-x-auto overflow-y-auto flex flex-col gap-[3px]"
      >
        <div className="min-w-[680px] flex-1 min-h-0 grid grid-rows-8 gap-[3px]">
          {seq.tracks.map((track, ti) => {
            const hitVel = isPlaying && seqFlash ? seqFlash.hits[ti] : undefined;
            const isSkipped = Boolean(isPlaying && seqFlash && seqFlash.skippedTracks.includes(ti));
            return (
              <div
                key={ti}
                className="grid gap-[3px]"
                style={{
                  gridTemplateColumns: `90px repeat(${seq.length}, minmax(0, 1fr))`,
                }}
              >
                <button
                  type="button"
                  aria-pressed={track.muted}
                  onClick={() =>
                    onUpdateSequencer((prev) => ({
                      ...prev,
                      tracks: prev.tracks.map((item, idx) =>
                        idx === ti ? { ...item, muted: !item.muted } : item
                      ),
                    }))
                  }
                  className={`rounded-[var(--r-control)] border px-[6px] flex flex-col justify-center items-start text-left cursor-pointer ${
                    hitVel !== undefined
                      ? 'bg-[var(--c-accent-surface)] text-[var(--c-fg-bright)] border-[var(--c-accent)]'
                      : isSkipped
                        ? 'bg-[var(--c-surface-alt)] text-[var(--c-muted)] border-[var(--c-line-strong)]'
                        : track.muted
                          ? 'bg-[var(--c-surface-disabled)] text-[var(--c-dim)] border-[var(--c-line-subtle)]'
                          : 'bg-[var(--c-pad-idle)] text-[var(--c-fg)] border-[var(--c-line)]'
                  }`}
                >
                  <span className="text-[11px] font-bold leading-tight w-full flex items-center justify-between gap-[4px]">
                    <span className="flex items-center gap-[4px]">
                      <span
                        className={`w-[5px] h-[5px] rounded-[var(--r-led)] ${
                          hitVel !== undefined
                            ? 'hw-led-on'
                            : track.muted
                              ? 'bg-[var(--c-red-border)]'
                              : 'hw-led-off'
                        }`}
                      />
                      {track.label}
                    </span>
                    {hitVel !== undefined && (
                      <span className="text-[9px] text-[var(--c-accent)]">V{hitVel}</span>
                    )}
                    {isSkipped && <span className="text-[8px]">SKIP</span>}
                  </span>
                  <span className="text-[9px] text-[var(--c-muted)] leading-tight pl-[9px]">
                    {noteName(track.note)} · CH{track.channel === 0 ? preset.globalChannel : track.channel}
                  </span>
                </button>

                {track.steps.slice(0, seq.length).map((on, si) => {
                  const isPlayhead = isPlaying && si === currentStep % seq.length;
                  const beatGroup = Math.floor(si / 4) % 2 === 0;
                  const didTrigger = isPlayhead && hitVel !== undefined;
                  const didSkip = isPlayhead && isSkipped;
                  const vel = track.velocities?.[si] ?? track.velocity ?? 100;
                  const velPct = Math.max(10, Math.round((vel / 127) * 100));
                  return (
                    <button
                      key={si}
                      type="button"
                      aria-label={`${track.label} шаг ${si + 1} велосити ${vel}`}
                      aria-pressed={on}
                      data-testid={`seq-${ti}-${si}`}
                      onPointerDown={(e) => handleCellDown(ti, si, on, vel, e)}
                      onPointerEnter={() => handleCellEnter(ti, si)}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`relative rounded-[var(--r-control)] border overflow-hidden cursor-pointer flex flex-col justify-between ${
                        on
                          ? didTrigger
                            ? 'bg-[var(--c-accent-surface)] border-[var(--c-fg-bright)]'
                            : didSkip
                              ? 'bg-[var(--c-surface-alt)] border-[var(--c-line-strong)]'
                              : 'bg-[var(--c-accent-surface)] border-[var(--c-accent-soft)]'
                          : isPlayhead
                            ? 'bg-[var(--c-amber-surface)] border-[var(--c-amber)]'
                            : beatGroup
                              ? 'bg-[var(--c-surface-alt)] border-[var(--c-line)]'
                              : 'bg-[var(--c-surface-track)] border-[var(--c-line-subtle)]'
                      }`}
                    >
                      {/* Step level bar for VEL mode or active TR-808 indicator */}
                      {on && !didSkip && editMode === 'vel' && (
                        <div
                          style={{ height: `${velPct}%` }}
                          className={`pointer-events-none absolute inset-x-0 bottom-0 ${
                            didTrigger ? 'bg-[var(--c-fg-bright)]/85' : 'bg-[var(--c-accent)]/75'
                          }`}
                        />
                      )}

                      {on && !didSkip && editMode === 'steps' && (
                        <div
                          className={`pointer-events-none w-full h-[5px] ${
                            didTrigger
                              ? 'bg-[var(--c-fg-bright)]'
                              : beatGroup
                                ? 'bg-[var(--c-accent)]'
                                : 'bg-[var(--c-amber)]'
                          }`}
                        />
                      )}

                      {on && !didSkip && editMode === 'steps' && (
                        <div
                          style={{ width: `${velPct}%` }}
                          className={`pointer-events-none h-[3px] mt-auto mb-[4px] mx-auto rounded-[1px] ${
                            didTrigger ? 'bg-[var(--c-fg-bright)]' : 'bg-[var(--c-accent)]/70'
                          }`}
                        />
                      )}

                      {on && editMode === 'vel' && (
                        <span
                          className={`pointer-events-none relative z-10 m-auto text-[9px] font-bold ${
                            !didSkip && velPct > 55 ? 'text-[var(--c-accent-fg)]' : 'text-[var(--c-fg)]'
                          }`}
                        >
                          {vel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
