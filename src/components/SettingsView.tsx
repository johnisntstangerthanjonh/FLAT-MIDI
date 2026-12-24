import { useRef } from 'react';
import type { ChangeEvent } from 'react';
import type { UsePWAInstallResult } from '../hooks/usePWAInstall';
import type { MidiPreset } from '../midi/presets';
import { noteName } from '../midi/protocol';
import type { MidiPortInfo, UsbMidiStatus } from '../midi/webMidiTransport';
import { THEME_OPTIONS, type AppTheme } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  preset: MidiPreset;
  onUpdatePreset: (updater: (prev: MidiPreset) => MidiPreset) => void;
  usbStatus: UsbMidiStatus;
  usbError: string | null;
  ports: MidiPortInfo[];
  selectedPortId: string | null;
  onSelectPort: (portId: string | null) => void;
  inputPorts: MidiPortInfo[];
  selectedInputId: string | null;
  onSelectInputPort: (portId: string | null) => void;
  onRefreshPorts: () => void;
  audioPreviewEnabled: boolean;
  onToggleAudioPreview: () => void;
  lastMidiMessage: string;
  activeNoteCount: number;
  presetNotice: { type: 'ok' | 'error'; text: string } | null;
  onExportPreset: () => void;
  onImportPresetText: (text: string) => void;
  onResetPreset: () => void;
  pwa: UsePWAInstallResult;
  theme: AppTheme;
  onSelectTheme: (theme: AppTheme) => void;
}

interface NumberStepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  format?: (val: number) => string;
  onChange: (next: number) => void;
}

function NumberStepper({ label, value, min, max, format, onChange }: NumberStepperProps) {
  return (
    <div className="flex items-center justify-between gap-[8px] min-h-[34px]">
      <span className="text-[12px] text-[var(--c-fg-soft)]">{label}</span>
      <div className="flex items-center gap-[4px] shrink-0">
        <button
          type="button"
          aria-label={`${label}: уменьшить`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="h-[32px] w-[32px] hw-btn text-[14px] font-bold disabled:text-[var(--c-dim)] cursor-pointer"
        >
          -
        </button>
        <span className="h-[32px] min-w-[68px] px-[6px] hw-well text-[var(--c-well-fg)] text-[12px] flex items-center justify-center whitespace-nowrap">
          {format ? format(value) : value}
        </span>
        <button
          type="button"
          aria-label={`${label}: увеличить`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="h-[32px] w-[32px] hw-btn text-[14px] font-bold disabled:text-[var(--c-dim)] cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  active: boolean;
  onText: string;
  offText: string;
  onToggle: () => void;
}

function ToggleRow({ label, active, onText, offText, onToggle }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-[8px] min-h-[34px]">
      <span className="text-[12px] text-[var(--c-fg-soft)]">{label}</span>
      <button
        type="button"
        aria-pressed={active}
        onClick={onToggle}
        className={`h-[32px] min-w-[96px] px-[10px] text-[12px] font-semibold cursor-pointer ${
          active ? 'hw-btn-active' : 'hw-btn'
        }`}
      >
        {active ? onText : offText}
      </button>
    </div>
  );
}

function formatScopedChannel(ch: number): string {
  return ch === 0 ? 'GLOBAL' : `CH ${ch}`;
}

export function SettingsView({
  preset,
  onUpdatePreset,
  usbStatus,
  usbError,
  ports,
  selectedPortId,
  onSelectPort,
  inputPorts,
  selectedInputId,
  onSelectInputPort,
  onRefreshPorts,
  audioPreviewEnabled,
  onToggleAudioPreview,
  lastMidiMessage,
  activeNoteCount,
  presetNotice,
  onExportPreset,
  onImportPresetText,
  onResetPreset,
  pwa,
  theme,
  onSelectTheme,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportPresetText(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const statusText =
    usbStatus === 'connected'
      ? 'ПОДКЛЮЧЕНО'
      : usbStatus === 'unsupported'
        ? 'WEB MIDI НЕ ПОДДЕРЖИВАЕТСЯ'
        : usbStatus === 'denied'
          ? 'ДОСТУП ОТКЛОНЁН'
          : 'НЕТ УСТРОЙСТВА';

  return (
    <div
      data-testid="settings-view"
      className="h-full w-full p-[6px] hw-chassis overflow-y-auto"
    >
      <div className="max-w-[1100px] mx-auto grid grid-cols-1 lg:grid-cols-2 gap-[6px] pb-[6px]">
        {/* DESIGN VARIANT PICKER */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px] lg:col-span-2">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            ВАРИАНТ ДИЗАЙНА
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[6px]">
            {(['roland', 'studio'] as AppTheme[]).map((id) => {
              const meta = THEME_OPTIONS[id];
              const isActive = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={isActive}
                  data-testid={`theme-option-${id}`}
                  onClick={() => onSelectTheme(id)}
                  className={`p-[10px] text-left cursor-pointer flex items-center gap-[10px] rounded-[var(--r-control)] border ${
                    isActive
                      ? 'bg-[var(--c-accent-surface)] border-[var(--c-accent)] text-[var(--c-fg-bright)]'
                      : 'hw-btn text-[var(--c-fg)]'
                  }`}
                >
                  <div
                    style={{ backgroundColor: meta.swatchBg }}
                    className="w-[44px] h-[36px] shrink-0 rounded-[4px] border border-black/25 p-[4px] grid grid-cols-2 gap-[2px]"
                  >
                    <span
                      style={{ backgroundColor: meta.swatchPanel }}
                      className="rounded-[1px] border border-black/10"
                    />
                    <span
                      style={{ backgroundColor: meta.swatchAccent }}
                      className="rounded-[1px]"
                    />
                    <span
                      style={{ backgroundColor: meta.swatchPanel }}
                      className="col-span-2 rounded-[1px] border border-black/10"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-[6px]">
                      <span
                        className={`inline-block w-[6px] h-[6px] shrink-0 ${
                          isActive ? 'hw-led-on' : 'hw-led-off'
                        }`}
                      />
                      <span className="text-[12px] font-bold tracking-[0.03em] truncate">
                        {meta.shortLabel}. {meta.name}
                      </span>
                    </div>
                    <div className="text-[10px] text-[var(--c-muted)] mt-[2px] truncate">
                      {meta.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-[var(--c-muted)]">
            Быстрое переключение на любом экране — кнопка D1 / D2 в верхней панели.
          </p>
        </section>

        {/* OFFLINE / ANDROID PWA */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px] lg:col-span-2">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            ПРИЛОЖЕНИЕ И ОФФЛАЙН (ANDROID / PWA)
          </h2>
          <PWAInstallButton pwa={pwa} variant="panel" />
        </section>

        {/* USB MIDI */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            USB / WEB MIDI
          </h2>

          <div className="flex items-center justify-between gap-[8px] text-[12px]">
            <span className="text-[var(--c-fg-soft)]">СТАТУС</span>
            <span
              className={`flex items-center gap-[6px] font-semibold ${
                usbStatus === 'connected' ? 'text-[var(--c-green-fg)]' : 'text-[var(--c-fg)]'
              }`}
            >
              <span
                className={`inline-block w-[6px] h-[6px] rounded-[var(--r-led)] ${
                  usbStatus === 'connected' ? 'bg-[var(--c-green)]' : 'hw-led-off'
                }`}
              />
              {statusText}
            </span>
          </div>

          {usbError && (
            <div className="hw-well border-[var(--c-red)] p-[6px] text-[11px] text-[#F5B2B2]">
              {usbError}
            </div>
          )}

          <div className="flex items-center gap-[4px]">
            <select
              aria-label="Выходной MIDI-порт"
              value={selectedPortId ?? ''}
              onChange={(e) => onSelectPort(e.target.value || null)}
              className="flex-1 h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[12px]"
            >
              <option value="">-- MIDI OUT --</option>
              {ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onRefreshPorts}
              className="h-[32px] px-[10px] hw-btn text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              ОБНОВИТЬ
            </button>
          </div>

          <select
            aria-label="Входной MIDI-порт (обратная связь MCU)"
            value={selectedInputId ?? ''}
            onChange={(e) => onSelectInputPort(e.target.value || null)}
            className="w-full h-[32px] pl-[8px] pr-[26px] hw-well text-[var(--c-well-fg)] text-[12px]"
          >
            <option value="">-- MIDI IN (MCU FEEDBACK) --</option>
            {inputPorts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <ToggleRow
            label="ЛОКАЛЬНЫЙ ЗВУК (ТЕСТ)"
            active={audioPreviewEnabled}
            onText="ON"
            offText="OFF"
            onToggle={onToggleAudioPreview}
          />

          <div className="border-t border-[var(--c-line)] pt-[6px] hw-well px-[8px] py-[6px] flex items-center justify-between gap-[8px] text-[11px]">
            <span className="text-[var(--c-muted)]">НОТ: {activeNoteCount}</span>
            <span data-testid="last-midi-message" className="truncate text-[var(--c-fg)]">
              {lastMidiMessage || '—'}
            </span>
          </div>
        </section>

        {/* PRESET */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            ПРЕСЕТ И КАНАЛ
          </h2>

          <div className="flex items-center justify-between gap-[8px]">
            <label htmlFor="preset-name" className="text-[12px] text-[var(--c-fg-soft)]">
              ИМЯ
            </label>
            <input
              id="preset-name"
              type="text"
              maxLength={32}
              value={preset.name}
              onChange={(e) =>
                onUpdatePreset((prev) => ({
                  ...prev,
                  name: e.target.value,
                }))
              }
              className="h-[32px] w-[180px] px-[8px] hw-well text-[var(--c-well-fg)] text-[12px]"
            />
          </div>

          <NumberStepper
            label="ГЛОБАЛЬНЫЙ КАНАЛ"
            value={preset.globalChannel}
            min={1}
            max={16}
            format={(v) => `CH ${v}`}
            onChange={(v) => onUpdatePreset((prev) => ({ ...prev, globalChannel: v }))}
          />

          <NumberStepper
            label="MPE BEND (± ПОЛУТ.)"
            value={preset.mpe.bendRange}
            min={2}
            max={48}
            format={(v) => `±${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, mpe: { ...prev.mpe, bendRange: v } }))
            }
          />

          <div className="grid grid-cols-3 gap-[4px] pt-[2px]">
            <button
              type="button"
              onClick={onExportPreset}
              className="h-[34px] px-[4px] hw-btn text-[10px] sm:text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              ЭКСПОРТ JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-[34px] px-[4px] hw-btn text-[10px] sm:text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              ИМПОРТ JSON
            </button>
            <button
              type="button"
              onClick={onResetPreset}
              className="h-[34px] px-[4px] hw-btn text-[10px] sm:text-[11px] font-semibold whitespace-nowrap cursor-pointer"
            >
              СБРОС
            </button>
          </div>

          <input
            ref={fileInputRef}
            data-testid="preset-file-input"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          {presetNotice && (
            <div
              data-testid="preset-notice"
              className={`hw-well p-[6px] text-[11px] ${
                presetNotice.type === 'error'
                  ? 'border-[var(--c-red)] text-[#F5B2B2]'
                  : 'border-[var(--c-line-strong)] text-[var(--c-well-fg)]'
              }`}
            >
              {presetNotice.text}
            </div>
          )}
        </section>

        {/* PADS */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            PADS (4×4)
          </h2>
          <NumberStepper
            label="КАНАЛ"
            value={preset.pads.channel}
            min={0}
            max={16}
            format={formatScopedChannel}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, pads: { ...prev.pads, channel: v } }))
            }
          />
          <NumberStepper
            label="БАЗОВАЯ НОТА"
            value={preset.pads.baseNote}
            min={0}
            max={112}
            format={(v) => `${noteName(v)} (${v})`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, pads: { ...prev.pads, baseNote: v } }))
            }
          />
          <ToggleRow
            label="VELOCITY"
            active={preset.pads.velocityMode === 'pos-y'}
            onText="POS-Y"
            offText="FIXED"
            onToggle={() =>
              onUpdatePreset((prev) => ({
                ...prev,
                pads: {
                  ...prev.pads,
                  velocityMode: prev.pads.velocityMode === 'pos-y' ? 'fixed' : 'pos-y',
                },
              }))
            }
          />
          <NumberStepper
            label="ФИКС. VELOCITY"
            value={preset.pads.fixedVelocity}
            min={1}
            max={127}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, pads: { ...prev.pads, fixedVelocity: v } }))
            }
          />
        </section>

        {/* KEYS */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            KEYS
          </h2>
          <NumberStepper
            label="КАНАЛ"
            value={preset.keys.channel}
            min={0}
            max={16}
            format={formatScopedChannel}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, channel: v } }))
            }
          />
          <NumberStepper
            label="НАЧАЛЬНАЯ ОКТАВА"
            value={preset.keys.startOctave}
            min={0}
            max={7}
            format={(v) => `C${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, startOctave: v } }))
            }
          />
          <NumberStepper
            label="ОКТАВ НА ЭКРАНЕ"
            value={preset.keys.octaves}
            min={1}
            max={3}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, octaves: v } }))
            }
          />
          <ToggleRow
            label="VELOCITY"
            active={preset.keys.velocityMode === 'pos-y'}
            onText="POS-Y"
            offText="FIXED"
            onToggle={() =>
              onUpdatePreset((prev) => ({
                ...prev,
                keys: {
                  ...prev.keys,
                  velocityMode: prev.keys.velocityMode === 'pos-y' ? 'fixed' : 'pos-y',
                },
              }))
            }
          />
          <NumberStepper
            label="ФИКС. VELOCITY"
            value={preset.keys.fixedVelocity}
            min={1}
            max={127}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, fixedVelocity: v } }))
            }
          />
          <NumberStepper
            label="MOD CC (ВЕРТ.)"
            value={preset.keys.modCc}
            min={0}
            max={127}
            format={(v) => `CC ${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, modCc: v } }))
            }
          />
          <NumberStepper
            label="PITCH BEND (± ПОЛУТ.)"
            value={preset.keys.pitchBendRange}
            min={1}
            max={24}
            format={(v) => `±${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, keys: { ...prev.keys, pitchBendRange: v } }))
            }
          />
        </section>

        {/* XY */}
        <section className="hw-panel p-[10px] flex flex-col gap-[8px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            XY PAD
          </h2>
          <NumberStepper
            label="КАНАЛ"
            value={preset.xy.channel}
            min={0}
            max={16}
            format={formatScopedChannel}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, channel: v } }))
            }
          />
          <NumberStepper
            label="ОСЬ X (CC)"
            value={preset.xy.xCc}
            min={0}
            max={127}
            format={(v) => `CC ${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, xCc: v } }))
            }
          />
          <NumberStepper
            label="ОСЬ Y (CC)"
            value={preset.xy.yCc}
            min={0}
            max={127}
            format={(v) => `CC ${v}`}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, yCc: v } }))
            }
          />
          <NumberStepper
            label="GATE НОТА"
            value={preset.xy.gateNote}
            min={-1}
            max={127}
            format={(v) => (v < 0 ? 'OFF' : `${noteName(v)}`)}
            onChange={(v) =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, gateNote: v } }))
            }
          />
          <ToggleRow
            label="ИНВЕРСИЯ X"
            active={preset.xy.invertX}
            onText="ON"
            offText="OFF"
            onToggle={() =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, invertX: !prev.xy.invertX } }))
            }
          />
          <ToggleRow
            label="ИНВЕРСИЯ Y"
            active={preset.xy.invertY}
            onText="ON"
            offText="OFF"
            onToggle={() =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, invertY: !prev.xy.invertY } }))
            }
          />
          <ToggleRow
            label="УДЕРЖАНИЕ (HOLD)"
            active={preset.xy.hold}
            onText="ON"
            offText="OFF"
            onToggle={() =>
              onUpdatePreset((prev) => ({ ...prev, xy: { ...prev.xy, hold: !prev.xy.hold } }))
            }
          />
        </section>

        {/* FADERS */}
        <section className="hw-panel p-[10px] flex flex-col gap-[6px]">
          <h2 className="text-[11px] font-bold tracking-[0.06em] text-[var(--c-accent)] border-b border-[var(--c-line)] pb-[5px]">
            FADERS (1–8)
          </h2>

          <div className="grid grid-cols-[28px_1fr_68px_68px] gap-[4px] text-[10px] text-[var(--c-muted)]">
            <span>#</span>
            <span>МЕТКА</span>
            <span>CC</span>
            <span>CH</span>
          </div>

          {preset.faders.map((fader, i) => (
            <div key={i} className="grid grid-cols-[28px_1fr_68px_68px] gap-[4px] items-center">
              <span className="text-[11px] text-[var(--c-muted)]">F{i + 1}</span>
              <input
                type="text"
                aria-label={`Метка фейдера ${i + 1}`}
                maxLength={8}
                value={fader.label}
                onChange={(e) => {
                  const label = e.target.value.toUpperCase();
                  onUpdatePreset((prev) => ({
                    ...prev,
                    faders: prev.faders.map((item, idx) =>
                      idx === i ? { ...item, label } : item
                    ),
                  }));
                }}
                className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px] min-w-0"
              />
              <input
                type="number"
                aria-label={`CC фейдера ${i + 1}`}
                min={0}
                max={127}
                value={fader.cc}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (Number.isNaN(parsed)) return;
                  const cc = Math.max(0, Math.min(127, parsed));
                  onUpdatePreset((prev) => ({
                    ...prev,
                    faders: prev.faders.map((item, idx) =>
                      idx === i ? { ...item, cc } : item
                    ),
                  }));
                }}
                className="h-[30px] px-[6px] hw-well text-[var(--c-well-fg)] text-[11px] min-w-0"
              />
              <select
                aria-label={`Канал фейдера ${i + 1}`}
                value={fader.channel}
                onChange={(e) => {
                  const channel = Number(e.target.value);
                  onUpdatePreset((prev) => ({
                    ...prev,
                    faders: prev.faders.map((item, idx) =>
                      idx === i ? { ...item, channel } : item
                    ),
                  }));
                }}
                className="h-[30px] pl-[6px] pr-[24px] hw-well text-[var(--c-well-fg)] text-[11px] min-w-0"
              >
                <option value={0}>GLB</option>
                {Array.from({ length: 16 }, (_, chIdx) => (
                  <option key={chIdx + 1} value={chIdx + 1}>
                    {chIdx + 1}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
