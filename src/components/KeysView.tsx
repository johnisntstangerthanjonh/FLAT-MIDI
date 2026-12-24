import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { buildKeyboardLayout, hitTestKeyboard } from '../midi/keyboardLayout';
import type { KeysExprMode, MidiPreset } from '../midi/presets';
import { clamp7, computeVelocityFromY, noteName, resolveChannel } from '../midi/protocol';

export interface MpeVoiceUi {
  channel: number;
  note: number;
  pbSemi: number;
  cc74: number;
  pressure: number;
}

interface KeysViewProps {
  preset: MidiPreset;
  activeNotes: Set<number>;
  arpPlayingNote: number | null;
  mpeVoices: MpeVoiceUi[];
  resetToken: number;
  onChangeOctave: (startOctave: number) => void;
  onChangeOctaves?: (octaves: number) => void;
  onChangeExprMode: (mode: KeysExprMode) => void;
  onToggleMpe: () => void;
  onModCc: (channel: number, cc: number, value: number) => void;
  onPitchBend: (channel: number, semitoneOffset: number, bendRange: number) => void;
  onMpeDown: (pointerId: number, note: number, velocity: number, normX: number, normY: number) => void;
  onMpeMove: (pointerId: number, normX: number, normY: number) => void;
  onMpeUp: (pointerId: number) => void;
  onNotePress: (pointerId: number, channel: number, note: number, velocity: number) => void;
  onNoteMove: (pointerId: number, channel: number, note: number | null, velocity: number) => void;
  onNoteRelease: (pointerId: number) => void;
}

const EXPR_MODES: { id: KeysExprMode; label: string }[] = [
  { id: 'gliss', label: 'GLISS' },
  { id: 'mod', label: 'MOD' },
  { id: 'pitch', label: 'PITCH' },
];

export function KeysView({
  preset,
  activeNotes,
  arpPlayingNote,
  mpeVoices,
  resetToken,
  onChangeOctave,
  onChangeOctaves,
  onChangeExprMode,
  onToggleMpe,
  onModCc,
  onPitchBend,
  onMpeDown,
  onMpeMove,
  onMpeUp,
  onNotePress,
  onNoteMove,
  onNoteRelease,
}: KeysViewProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Set<number>>(new Set());
  const pointerToNoteRef = useRef<Map<number, number>>(new Map());
  const exprStartRef = useRef<Map<number, { startX: number; startY: number }>>(new Map());
  const lastExprSendRef = useRef<{ ts: number; modVal: number; pbSemi: number }>({
    ts: 0,
    modVal: -1,
    pbSemi: 0,
  });

  const [pressedNotes, setPressedNotes] = useState<Set<number>>(() => new Set());
  const [liveModValue, setLiveModValue] = useState<number>(64);
  const [livePitchSemi, setLivePitchSemi] = useState<number>(0);

  const layout = useMemo(
    () => buildKeyboardLayout(preset.keys.startOctave, preset.keys.octaves),
    [preset.keys.startOctave, preset.keys.octaves]
  );

  const keyChannel = resolveChannel(preset.keys.channel, preset.globalChannel);
  const exprMode = preset.keys.exprMode;

  useEffect(() => {
    activePointersRef.current.clear();
    pointerToNoteRef.current.clear();
    exprStartRef.current.clear();
    setPressedNotes(new Set());
    setLivePitchSemi(0);
  }, [resetToken]);

  const syncPressed = useCallback(() => {
    setPressedNotes(new Set(pointerToNoteRef.current.values()));
  }, []);

  const getHit = useCallback(
    (clientX: number, clientY: number) => {
      const el = surfaceRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const normX = (clientX - rect.left) / rect.width;
      const normY = (clientY - rect.top) / rect.height;
      const note = hitTestKeyboard(layout, normX, normY);
      return { note, normX, normY };
    },
    [layout]
  );

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      const el = surfaceRef.current;
      if (!el) return;
      e.preventDefault();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      activePointersRef.current.add(e.pointerId);

      const hit = getHit(e.clientX, e.clientY);
      if (!hit || hit.note === null) return;
      const normX = Math.max(0, Math.min(1, hit.normX));
      const normY = Math.max(0, Math.min(1, hit.normY));

      exprStartRef.current.set(e.pointerId, { startX: normX, startY: normY });

      const vel = computeVelocityFromY(normY, preset.keys.velocityMode, preset.keys.fixedVelocity);
      pointerToNoteRef.current.set(e.pointerId, hit.note);

      if (preset.mpe.enabled) {
        onMpeDown(e.pointerId, hit.note, vel, normX, normY);
      } else {
        if (exprMode === 'mod') {
          const modVal = clamp7((1 - normY) * 127);
          lastExprSendRef.current.modVal = modVal;
          setLiveModValue(modVal);
          onModCc(keyChannel, preset.keys.modCc, modVal);
        }
        onNotePress(e.pointerId, keyChannel, hit.note, vel);
      }
      syncPressed();
    },
    [
      exprMode,
      getHit,
      keyChannel,
      onModCc,
      onMpeDown,
      onNotePress,
      preset.keys.fixedVelocity,
      preset.keys.modCc,
      preset.keys.velocityMode,
      preset.mpe.enabled,
      syncPressed,
    ]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      const el = surfaceRef.current;
      if (!el) return;
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

      if (preset.mpe.enabled) {
        onMpeMove(e.pointerId, normX, normY);
        return;
      }

      const now = performance.now();

      if (exprMode === 'mod') {
        const modVal = clamp7((1 - normY) * 127);
        if (modVal !== lastExprSendRef.current.modVal && now - lastExprSendRef.current.ts >= 14) {
          lastExprSendRef.current.ts = now;
          lastExprSendRef.current.modVal = modVal;
          setLiveModValue(modVal);
          onModCc(keyChannel, preset.keys.modCc, modVal);
        }
        return;
      }

      if (exprMode === 'pitch') {
        const start = exprStartRef.current.get(e.pointerId);
        if (!start) return;
        // Full key span of ~0.25 width yields full pitch bend range
        const rawDelta = (normX - start.startX) / 0.25;
        const clamped = Math.max(-1, Math.min(1, rawDelta));
        const semi = clamped * preset.keys.pitchBendRange;
        const rounded = Math.round(semi * 20) / 20;
        if (rounded !== lastExprSendRef.current.pbSemi && now - lastExprSendRef.current.ts >= 14) {
          lastExprSendRef.current.ts = now;
          lastExprSendRef.current.pbSemi = rounded;
          setLivePitchSemi(rounded);
          onPitchBend(keyChannel, rounded, preset.keys.pitchBendRange);
        }
        return;
      }

      // GLISS mode
      const hit = getHit(e.clientX, e.clientY);
      if (!hit || hit.note === null) {
        if (pointerToNoteRef.current.has(e.pointerId)) {
          pointerToNoteRef.current.delete(e.pointerId);
          onNoteMove(e.pointerId, keyChannel, null, 0);
          syncPressed();
        }
        return;
      }

      const prevNote = pointerToNoteRef.current.get(e.pointerId);
      if (prevNote === hit.note) return;

      const vel = computeVelocityFromY(hit.normY, preset.keys.velocityMode, preset.keys.fixedVelocity);
      pointerToNoteRef.current.set(e.pointerId, hit.note);
      onNoteMove(e.pointerId, keyChannel, hit.note, vel);
      syncPressed();
    },
    [
      exprMode,
      getHit,
      keyChannel,
      onModCc,
      onMpeMove,
      onNoteMove,
      onPitchBend,
      preset.keys.fixedVelocity,
      preset.keys.modCc,
      preset.keys.pitchBendRange,
      preset.keys.velocityMode,
      preset.mpe.enabled,
      syncPressed,
    ]
  );

  const handlePointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointersRef.current.has(e.pointerId) && !pointerToNoteRef.current.has(e.pointerId)) {
        return;
      }
      activePointersRef.current.delete(e.pointerId);
      pointerToNoteRef.current.delete(e.pointerId);
      exprStartRef.current.delete(e.pointerId);

      if (preset.mpe.enabled) {
        onMpeUp(e.pointerId);
      } else {
        onNoteRelease(e.pointerId);
        if (exprMode === 'pitch' && activePointersRef.current.size === 0) {
          lastExprSendRef.current.pbSemi = 0;
          setLivePitchSemi(0);
          onPitchBend(keyChannel, 0, preset.keys.pitchBendRange);
        }
      }
      syncPressed();
    },
    [exprMode, keyChannel, onMpeUp, onNoteRelease, onPitchBend, preset.keys.pitchBendRange, preset.mpe.enabled, syncPressed]
  );

  return (
    <div className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-[6px]">
        <div className="flex items-center gap-[4px]">
          <button
            type="button"
            disabled={preset.keys.startOctave <= 0}
            onClick={() => onChangeOctave(Math.max(0, preset.keys.startOctave - 1))}
            className="h-[32px] px-[8px] sm:px-[12px] text-[11px] font-semibold hw-btn cursor-pointer"
          >
            OCT-
          </button>
          <span className="h-[32px] px-[8px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
            {noteName(layout.minNote)}–{noteName(layout.maxNote)}
          </span>
          <button
            type="button"
            disabled={preset.keys.startOctave >= 7}
            onClick={() => onChangeOctave(Math.min(7, preset.keys.startOctave + 1))}
            className="h-[30px] sm:h-[32px] px-[8px] sm:px-[12px] text-[11px] font-semibold hw-btn cursor-pointer"
          >
            OCT+
          </button>
          {onChangeOctaves && (
            <button
              type="button"
              data-testid="keys-span-toggle"
              aria-label="Количество октав на экране"
              onClick={() => {
                const next = preset.keys.octaves === 1 ? 2 : preset.keys.octaves === 2 ? 3 : 1;
                onChangeOctaves(next);
              }}
              className="h-[30px] sm:h-[32px] px-[8px] text-[10px] sm:text-[11px] font-bold hw-btn text-[var(--c-accent)] cursor-pointer whitespace-nowrap"
            >
              {preset.keys.octaves}O
            </button>
          )}
        </div>

        {/* GarageBand-style Synth Expression Mode Switch */}
        <div className="flex items-center gap-[4px]">
          <div className="flex items-center gap-[2px]">
            {EXPR_MODES.map((m) => {
              const active = !preset.mpe.enabled && exprMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`keys-mode-${m.id}`}
                  aria-pressed={active}
                  disabled={preset.mpe.enabled}
                  onClick={() => onChangeExprMode(m.id)}
                  className={`h-[32px] px-[9px] text-[10px] sm:text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    active ? 'hw-btn-active' : 'hw-btn'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="keys-mpe-btn"
            aria-pressed={preset.mpe.enabled}
            onClick={onToggleMpe}
            className={`h-[32px] px-[9px] text-[10px] sm:text-[11px] font-bold flex items-center gap-[5px] whitespace-nowrap cursor-pointer ${
              preset.mpe.enabled ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-[5px] h-[5px] rounded-[var(--r-led)] ${
                preset.mpe.enabled ? 'bg-[var(--c-accent-fg)]' : 'hw-led-off'
              }`}
            />
            MPE
          </button>

          <span className="h-[32px] px-[8px] hw-well text-[var(--c-well-fg)] text-[10px] sm:text-[11px] flex items-center whitespace-nowrap">
            {preset.mpe.enabled
              ? 'CH 2-15'
              : exprMode === 'mod'
                ? `CC${preset.keys.modCc}:${liveModValue}`
                : exprMode === 'pitch'
                  ? `PB:${livePitchSemi >= 0 ? '+' : ''}${livePitchSemi.toFixed(1)}`
                  : `CH ${keyChannel}`}
          </span>
        </div>
      </div>

      {/* Live expression feedback strip for MOD / PITCH */}
      {!preset.mpe.enabled && exprMode === 'mod' && (
        <div className="shrink-0 h-[8px] w-full hw-well relative overflow-hidden">
          <div
            style={{ width: `${(liveModValue / 127) * 100}%` }}
            className="h-full bg-[var(--c-accent)]"
          />
        </div>
      )}
      {!preset.mpe.enabled && exprMode === 'pitch' && (
        <div className="shrink-0 h-[8px] w-full hw-well relative overflow-hidden">
          <div className="absolute inset-y-0 left-1/2 w-[1px] bg-[#F3F2ED]" />
          <div
            style={{
              left: `${livePitchSemi >= 0 ? 50 : 50 + (livePitchSemi / preset.keys.pitchBendRange) * 50}%`,
              width: `${Math.abs(livePitchSemi / preset.keys.pitchBendRange) * 50}%`,
            }}
            className="absolute inset-y-0 bg-[var(--c-accent)]"
          />
        </div>
      )}

      {/* Live MPE multi-voice channel bars */}
      {preset.mpe.enabled && mpeVoices.length > 0 && (
        <div
          data-testid="keys-mpe-voices"
          className="shrink-0 flex flex-wrap items-center gap-[4px]"
        >
          {mpeVoices.slice(0, 4).map((v) => (
            <div
              key={v.channel}
              className="hw-well border-[var(--c-accent)] px-[8px] py-[3px] flex items-center gap-[6px] text-[10px]"
            >
              <span className="font-bold text-[var(--c-accent)]">
                CH{v.channel} {noteName(v.note)}
              </span>
              <span className="text-[var(--c-well-fg)]">
                PB {v.pbSemi >= 0 ? '+' : ''}
                {v.pbSemi.toFixed(1)}
              </span>
              <span className="text-[var(--c-well-fg)]">74:{v.cc74}</span>
              <span className="text-[var(--c-well-fg)]">AT:{v.pressure}</span>
            </div>
          ))}
        </div>
      )}

      <div
        ref={surfaceRef}
        data-testid="keys-surface"
        data-channel={keyChannel}
        data-expr-mode={preset.mpe.enabled ? 'mpe' : exprMode}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        className="touch-surface relative flex-1 w-full hw-panel overflow-hidden"
      >
        {layout.whiteKeys.map((key, idx) => {
          const isArpNow = arpPlayingNote === key.note;
          const isActive = pressedNotes.has(key.note) || activeNotes.has(key.note);
          const isC = key.note % 12 === 0;
          return (
            <div
              key={key.note}
              data-note={key.note}
              data-active={isActive || isArpNow ? 'true' : 'false'}
              style={{
                left: `${key.x * 100}%`,
                width: `${key.width * 100}%`,
              }}
              className={`pointer-events-none absolute top-0 bottom-0 flex flex-col justify-end items-center pb-[12px] ${
                idx > 0 ? 'border-l border-[var(--c-key-white-border)]' : ''
              } ${
                isArpNow
                  ? 'bg-[var(--c-amber)] text-[#121216]'
                  : isActive
                    ? 'bg-[var(--c-accent)] text-[var(--c-accent-fg)]'
                    : 'bg-[var(--c-key-white)] text-[var(--c-key-white-fg)]'
              }`}
            >
              <span
                className={`text-[9px] sm:text-[12px] leading-none whitespace-nowrap ${
                  isC ? 'font-bold' : 'font-normal'
                }`}
              >
                {key.name}
              </span>
            </div>
          );
        })}

        {layout.blackKeys.map((key) => {
          const isArpNow = arpPlayingNote === key.note;
          const isActive = pressedNotes.has(key.note) || activeNotes.has(key.note);
          return (
            <div
              key={key.note}
              data-note={key.note}
              data-active={isActive || isArpNow ? 'true' : 'false'}
              style={{
                left: `${key.x * 100}%`,
                width: `${key.width * 100}%`,
                height: `${key.height * 100}%`,
              }}
              className={`pointer-events-none absolute top-0 border-x border-b border-[var(--c-key-black-border)] rounded-b-[var(--r-panel)] flex flex-col justify-end items-center pb-[8px] z-10 shadow-[0_3px_6px_rgba(0,0,0,0.45)] ${
                isArpNow
                  ? 'bg-[var(--c-amber)] text-[#121216]'
                  : isActive
                    ? 'bg-[var(--c-accent)] text-[var(--c-accent-fg)]'
                    : 'bg-[var(--c-key-black)] text-[var(--c-key-black-fg)]'
              }`}
            >
              <span className="hidden sm:inline text-[10px] leading-none whitespace-nowrap">
                {key.name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
