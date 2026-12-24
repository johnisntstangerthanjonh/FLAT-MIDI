import { useCallback, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { MidiPreset } from '../midi/presets';
import { clamp7, noteName, resolveChannel } from '../midi/protocol';
import type { XyAxisMode, XyCoords } from '../midi/xy';

interface XyViewProps {
  preset: MidiPreset;
  xyValue: XyCoords;
  axisMode: XyAxisMode;
  onChangeAxisMode: (mode: XyAxisMode) => void;
  onChangeXy: (channel: number, xCc: number, xVal: number, yCc: number, yVal: number) => void;
  onToggleHold: () => void;
  onNotePress: (pointerId: number, channel: number, note: number, velocity: number) => void;
  onNoteRelease: (pointerId: number) => void;
}

const AXIS_MODES: { mode: XyAxisMode; label: string; aria: string }[] = [
  { mode: 'xy', label: 'XY', aria: 'Обе оси X и Y' },
  { mode: 'x', label: 'X', aria: 'Только ось X (для MIDI Learn)' },
  { mode: 'y', label: 'Y', aria: 'Только ось Y (для MIDI Learn)' },
];

export function XyView({
  preset,
  xyValue,
  axisMode,
  onChangeAxisMode,
  onChangeXy,
  onToggleHold,
  onNotePress,
  onNoteRelease,
}: XyViewProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Set<number>>(new Set());
  const [isPressed, setIsPressed] = useState(false);

  const channel = resolveChannel(preset.xy.channel, preset.globalChannel);
  const xActive = axisMode === 'xy' || axisMode === 'x';
  const yActive = axisMode === 'xy' || axisMode === 'y';

  const updateFromClientPos = useCallback(
    (clientX: number, clientY: number) => {
      const el = surfaceRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      let normX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      let normY = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));

      if (preset.xy.invertX) normX = 1 - normX;
      if (preset.xy.invertY) normY = 1 - normY;

      const xVal = xActive ? clamp7(normX * 127) : xyValue.x;
      const yVal = yActive ? clamp7(normY * 127) : xyValue.y;
      onChangeXy(channel, preset.xy.xCc, xVal, preset.xy.yCc, yVal);
    },
    [
      channel,
      onChangeXy,
      preset.xy.invertX,
      preset.xy.invertY,
      preset.xy.xCc,
      preset.xy.yCc,
      xActive,
      xyValue.x,
      xyValue.y,
      yActive,
    ]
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

      const wasIdle = pointersRef.current.size === 0;
      pointersRef.current.add(e.pointerId);
      setIsPressed(true);
      updateFromClientPos(e.clientX, e.clientY);

      if (wasIdle && preset.xy.gateNote >= 0) {
        onNotePress(800000, channel, preset.xy.gateNote, 100);
      }
    },
    [channel, onNotePress, preset.xy.gateNote, updateFromClientPos]
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      e.preventDefault();
      updateFromClientPos(e.clientX, e.clientY);
    },
    [updateFromClientPos]
  );

  const handlePointerEnd = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.delete(e.pointerId);

      if (pointersRef.current.size === 0) {
        setIsPressed(false);
        if (!preset.xy.hold) {
          if (preset.xy.gateNote >= 0) {
            onNoteRelease(800000);
          }
        }
      }
    },
    [onNoteRelease, preset.xy.gateNote, preset.xy.hold]
  );

  const displayNormX = preset.xy.invertX ? 1 - xyValue.x / 127 : xyValue.x / 127;
  const displayNormY = preset.xy.invertY ? xyValue.y / 127 : 1 - xyValue.y / 127;

  return (
    <div className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]">
      <div className="h-[32px] shrink-0 flex items-center justify-between gap-[6px]">
        <div className="flex items-center gap-[4px] min-w-0">
          <span
            data-testid="xy-readout-x"
            className={`h-[32px] px-[8px] hw-well text-[10px] sm:text-[11px] flex items-center whitespace-nowrap ${
              axisMode === 'x'
                ? 'border-[var(--c-accent)] text-[var(--c-accent)]'
                : xActive
                  ? 'text-[var(--c-well-fg)]'
                  : 'text-[var(--c-dim)]'
            }`}
          >
            <span className="sm:hidden">X:{String(xyValue.x).padStart(3, '0')}</span>
            <span className="hidden sm:inline">X CC{preset.xy.xCc}: {String(xyValue.x).padStart(3, '0')}</span>
          </span>
          <span
            data-testid="xy-readout-y"
            className={`h-[32px] px-[8px] hw-well text-[10px] sm:text-[11px] flex items-center whitespace-nowrap ${
              axisMode === 'y'
                ? 'border-[var(--c-accent)] text-[var(--c-accent)]'
                : yActive
                  ? 'text-[var(--c-well-fg)]'
                  : 'text-[var(--c-dim)]'
            }`}
          >
            <span className="sm:hidden">Y:{String(xyValue.y).padStart(3, '0')}</span>
            <span className="hidden sm:inline">Y CC{preset.xy.yCc}: {String(xyValue.y).padStart(3, '0')}</span>
          </span>
          {preset.xy.gateNote >= 0 && (
            <span className="hidden md:flex h-[32px] px-[8px] hw-well text-[var(--c-well-muted)] text-[11px] items-center whitespace-nowrap">
              GATE {noteName(preset.xy.gateNote)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-[4px] shrink-0">
          <div role="group" aria-label="Блокировка осей XY" className="flex items-center gap-[3px]">
            {AXIS_MODES.map(({ mode, label, aria }) => {
              const selected = axisMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-label={aria}
                  aria-pressed={selected}
                  data-testid={`xy-mode-${mode}`}
                  onClick={() => onChangeAxisMode(mode)}
                  className={`h-[32px] min-w-[30px] sm:min-w-[36px] px-[6px] text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    selected ? 'hw-btn-active' : 'hw-btn'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-pressed={preset.xy.hold}
            onClick={() => {
              if (preset.xy.hold && preset.xy.gateNote >= 0) {
                onNoteRelease(800000);
              }
              onToggleHold();
            }}
            className={`h-[32px] px-[8px] sm:px-[12px] text-[11px] font-bold whitespace-nowrap cursor-pointer ${
              preset.xy.hold ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            HOLD
          </button>
          <span className="hidden sm:flex h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] items-center whitespace-nowrap">
            CH {channel}
          </span>
        </div>
      </div>

      <div
        ref={surfaceRef}
        data-testid="xy-surface"
        data-pressed={isPressed ? 'true' : 'false'}
        data-axis-mode={axisMode}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        className={`touch-surface relative flex-1 w-full hw-well overflow-hidden cursor-crosshair ${
          isPressed ? 'border-[var(--c-accent)]' : ''
        }`}
      >
        {/* Subtle engraved reference grid */}
        <div className="pointer-events-none absolute inset-y-0 left-1/4 w-[1px] bg-[var(--c-pad-idle)]" />
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-white/10" />
        <div className="pointer-events-none absolute inset-y-0 left-3/4 w-[1px] bg-[var(--c-pad-idle)]" />
        <div className="pointer-events-none absolute inset-x-0 top-1/4 h-[1px] bg-[var(--c-pad-idle)]" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-white/10" />
        <div className="pointer-events-none absolute inset-x-0 top-3/4 h-[1px] bg-[var(--c-pad-idle)]" />

        {/* Crosshair position lines */}
        <div
          style={{ left: `${displayNormX * 100}%` }}
          className={`pointer-events-none absolute inset-y-0 w-[1px] ${
            !xActive ? 'bg-white/15' : isPressed ? 'bg-[var(--c-accent)]' : 'bg-white/50'
          }`}
        />
        <div
          style={{ top: `${displayNormY * 100}%` }}
          className={`pointer-events-none absolute inset-x-0 h-[1px] ${
            !yActive ? 'bg-white/15' : isPressed ? 'bg-[var(--c-accent)]' : 'bg-white/50'
          }`}
        />

        {/* Machined square reticle */}
        <div
          style={{
            left: `calc(${displayNormX * 100}% - 10px)`,
            top: `calc(${displayNormY * 100}% - 10px)`,
          }}
          className={`pointer-events-none absolute w-[20px] h-[20px] rounded-[var(--r-control)] border flex items-center justify-center ${
            isPressed
              ? 'bg-[var(--c-well)] border-[var(--c-accent)]'
              : 'bg-[var(--c-well)] border-[#F3F2ED]'
          }`}
        >
          <span
            className={`w-[4px] h-[4px] rounded-[var(--r-led)] ${
              isPressed ? 'hw-led-on' : 'bg-[#F3F2ED]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
