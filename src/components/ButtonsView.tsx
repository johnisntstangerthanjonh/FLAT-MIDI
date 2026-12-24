import { useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type {
  HardwareButtonConfig,
  HardwareButtonMode,
  HardwareButtonType,
} from '../midi/buttons';
import type { MidiPreset } from '../midi/presets';
import { noteName, resolveChannel } from '../midi/protocol';

interface ButtonsViewProps {
  preset: MidiPreset;
  toggleStates: Record<number, boolean>;
  momentaryStates: Set<number>;
  flashStates: Set<number>;
  onButtonDown: (btn: HardwareButtonConfig) => void;
  onButtonUp: (btn: HardwareButtonConfig) => void;
  onUpdateButton: (id: number, patch: Partial<HardwareButtonConfig>) => void;
  onResetButtons: () => void;
}

const MODE_LABELS: Record<HardwareButtonMode, string> = {
  momentary: 'MOM',
  toggle: 'TGL',
  trigger: 'TRG',
};

export function ButtonsView({
  preset,
  toggleStates,
  momentaryStates,
  flashStates,
  onButtonDown,
  onButtonUp,
  onUpdateButton,
  onResetButtons,
}: ButtonsViewProps) {
  const [editMode, setEditMode] = useState(false);
  const [selectedId, setSelectedId] = useState(0);

  const selected = preset.buttons[selectedId] ?? preset.buttons[0];

  const handlePadDown = (btn: HardwareButtonConfig, e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (editMode) {
      setSelectedId(btn.id);
      return;
    }
    onButtonDown(btn);
  };

  const handlePadUp = (btn: HardwareButtonConfig) => {
    if (editMode) return;
    onButtonUp(btn);
  };

  return (
    <div
      data-testid="buttons-view"
      className="h-full w-full p-[6px] hw-chassis flex flex-col gap-[6px]"
    >
      {/* Top control strip */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-[6px]">
        <div className="flex items-center gap-[6px]">
          <button
            type="button"
            data-testid="btns-edit-toggle"
            aria-pressed={editMode}
            onClick={() => setEditMode((prev) => !prev)}
            className={`h-[32px] px-[12px] text-[11px] font-bold tracking-[0.04em] cursor-pointer whitespace-nowrap ${
              editMode ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            {editMode ? 'EDIT: ON' : 'EDIT'}
          </button>
          <span className="h-[32px] px-[10px] hw-well text-[var(--c-well-muted)] text-[11px] flex items-center whitespace-nowrap">
            {editMode ? `НАСТРОЙКА B${selected.id + 1}` : 'БАНК КНОПОК 4×4'}
          </span>
        </div>

        <div className="flex items-center gap-[6px]">
          {editMode && (
            <button
              type="button"
              onClick={onResetButtons}
              className="h-[32px] px-[10px] hw-btn text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              СБРОС
            </button>
          )}
          <span className="h-[32px] px-[10px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center whitespace-nowrap">
            CH {preset.globalChannel}
          </span>
        </div>
      </div>

      {/* Collapsible Button Editor Drawer */}
      {editMode && selected && (
        <div
          data-testid="btns-editor"
          className="shrink-0 hw-panel border-[var(--c-accent)]/60 p-[8px] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-[6px] items-end"
        >
          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>МЕТКА</span>
            <input
              type="text"
              maxLength={8}
              value={selected.label}
              onChange={(e) =>
                onUpdateButton(selected.id, { label: e.target.value.toUpperCase() })
              }
              className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px]"
            />
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>ТИП</span>
            <select
              value={selected.type}
              onChange={(e) =>
                onUpdateButton(selected.id, { type: e.target.value as HardwareButtonType })
              }
              className="h-[30px] pl-[6px] pr-[24px] hw-well text-[var(--c-well-fg)] text-[11px]"
            >
              <option value="cc">CC</option>
              <option value="note">NOTE</option>
              <option value="pc">PC</option>
            </select>
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>РЕЖИМ</span>
            <select
              value={selected.mode}
              onChange={(e) =>
                onUpdateButton(selected.id, { mode: e.target.value as HardwareButtonMode })
              }
              className="h-[30px] pl-[6px] pr-[24px] hw-well text-[var(--c-well-fg)] text-[11px]"
            >
              <option value="momentary">MOMENTARY</option>
              <option value="toggle">TOGGLE</option>
              <option value="trigger">TRIGGER</option>
            </select>
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>КАНАЛ</span>
            <select
              value={selected.channel}
              onChange={(e) =>
                onUpdateButton(selected.id, { channel: Number(e.target.value) })
              }
              className="h-[30px] pl-[6px] pr-[24px] hw-well text-[var(--c-well-fg)] text-[11px]"
            >
              <option value={0}>GLB ({preset.globalChannel})</option>
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  CH {i + 1}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>
              {selected.type === 'cc'
                ? 'CC #'
                : selected.type === 'note'
                  ? `НОТА (${noteName(selected.number)})`
                  : 'PROG #'}
            </span>
            <input
              type="number"
              min={0}
              max={127}
              value={selected.number}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                if (!Number.isNaN(n)) {
                  onUpdateButton(selected.id, { number: Math.max(0, Math.min(127, n)) });
                }
              }}
              className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px]"
            />
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>ON VAL</span>
            <input
              type="number"
              min={0}
              max={127}
              disabled={selected.type === 'pc'}
              value={selected.onValue}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                if (!Number.isNaN(n)) {
                  onUpdateButton(selected.id, { onValue: Math.max(0, Math.min(127, n)) });
                }
              }}
              className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px] disabled:text-[var(--c-dim)]"
            />
          </label>

          <label className="flex flex-col gap-[2px] text-[10px] text-[var(--c-muted)]">
            <span>OFF VAL</span>
            <input
              type="number"
              min={0}
              max={127}
              disabled={selected.type === 'pc' || selected.mode === 'trigger'}
              value={selected.offValue}
              onChange={(e) => {
                const n = parseInt(e.target.value, 10);
                if (!Number.isNaN(n)) {
                  onUpdateButton(selected.id, { offValue: Math.max(0, Math.min(127, n)) });
                }
              }}
              className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px] disabled:text-[var(--c-dim)]"
            />
          </label>
        </div>
      )}

      {/* 4x4 Hardware Tactile Button Matrix */}
      <div className="touch-surface flex-1 min-h-0 grid grid-cols-2 sm:grid-cols-4 grid-rows-8 sm:grid-rows-4 gap-[4px] sm:gap-[6px]">
        {preset.buttons.map((btn) => {
          const ch = resolveChannel(btn.channel, preset.globalChannel);
          const isToggled = Boolean(toggleStates[btn.id]);
          const isMom = momentaryStates.has(btn.id);
          const isFlashing = flashStates.has(btn.id);
          const isLit = isToggled || isMom || isFlashing;
          const isSelected = editMode && selectedId === btn.id;
          const ledClass = isLit
            ? btn.type === 'pc'
              ? 'hw-led-amber'
              : btn.label.includes('MUTE')
                ? 'hw-led-red'
                : 'hw-led-on'
            : 'hw-led-off';
          const specText =
            btn.type === 'note'
              ? `N ${noteName(btn.number)}`
              : btn.type === 'pc'
                ? `PC ${btn.number + 1}`
                : `CC ${btn.number}`;

          return (
            <button
              key={btn.id}
              type="button"
              data-testid={`hw-btn-${btn.id}`}
              data-lit={isLit ? 'true' : 'false'}
              aria-pressed={btn.mode === 'toggle' ? isToggled : isLit}
              onPointerDown={(e) => handlePadDown(btn, e)}
              onPointerUp={() => handlePadUp(btn)}
              onPointerCancel={() => handlePadUp(btn)}
              onPointerLeave={() => {
                if (momentaryStates.has(btn.id)) handlePadUp(btn);
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative h-full w-full p-[6px] [@media(max-height:460px)]:p-[5px] sm:p-[10px] flex flex-col justify-between items-start text-left cursor-pointer ${
                isLit ? 'hw-pad-held' : 'hw-pad-idle'
              } ${isSelected ? 'outline outline-1 outline-[var(--c-accent)] -outline-offset-1' : ''}`}
            >
              {/* Recessed Roland LED bar */}
              <div className="w-full flex items-center justify-between gap-[4px] pointer-events-none">
                <div className={`h-[3px] sm:h-[4px] w-[30px] sm:w-[42px] rounded-[1px] ${ledClass}`} />
                <span className="text-[9px] sm:text-[10px] text-[var(--c-muted)] font-semibold">
                  B{String(btn.id + 1).padStart(2, '0')} · {MODE_LABELS[btn.mode]}
                </span>
              </div>

              <div className="pointer-events-none text-[13px] [@media(max-height:460px)]:text-[13px] sm:text-[18px] font-bold tracking-[0.02em] leading-none text-[var(--c-fg-bright)]">
                {btn.label || `BTN ${btn.id + 1}`}
              </div>

              <div className="pointer-events-none w-full flex items-center justify-between text-[9px] sm:text-[10px] text-[var(--c-muted)]">
                <span>{specText}</span>
                <span>CH {ch}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
