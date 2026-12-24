import type { MidiPreset } from '../midi/presets';
import { noteName } from '../midi/protocol';
import type { SensorCapabilities } from '../midi/sensorCapabilities';
import type {
  ContinuousSensorConfig,
  SensorsPreset,
} from '../midi/sensorEngine';

export interface SensorTelemetry {
  orientationActive: boolean;
  orientationStatus: string | null;
  motionActive: boolean;
  motionStatus: string | null;
  proximityStatus: string | null;
  lightStatus: string | null;
  pitchDeg: number | null;
  rollDeg: number | null;
  yawDeg: number | null;
  pitchCc: number;
  rollCc: number;
  yawCc: number;
  shakeMag: number;
  shakeCc: number;
  hitPeak: number;
  hitFlashing: boolean;
  lastHitVelocity: number;
  proximityNear: boolean | null;
  proximityCc: number;
  lightLux: number | null;
  lightCc: number;
}

interface SensorsViewProps {
  preset: MidiPreset;
  capabilities: SensorCapabilities;
  telemetry: SensorTelemetry;
  onToggleSensor: (key: keyof SensorsPreset) => void;
  onUpdateContinuous: (
    key: 'pitch' | 'roll' | 'yaw' | 'shake' | 'ambientLight',
    patch: Partial<ContinuousSensorConfig>
  ) => void;
  onUpdateHit: (patch: Partial<SensorsPreset['hit']>) => void;
  onUpdateProximity: (patch: Partial<SensorsPreset['proximity']>) => void;
  onCalibrateOrientation: () => void;
}

function formatChannel(ch: number): string {
  return ch === 0 ? 'GLB' : `CH ${ch}`;
}

interface MiniStepperProps {
  label: string;
  value: number;
  step?: number;
  min: number;
  max: number;
  format?: (val: number) => string;
  onChange: (next: number) => void;
}

function MiniStepper({
  label,
  value,
  step = 1,
  min,
  max,
  format,
  onChange,
}: MiniStepperProps) {
  return (
    <div className="flex items-center justify-between gap-[6px] min-h-[30px]">
      <span className="text-[11px] text-[var(--c-fg-soft)] whitespace-nowrap">{label}</span>
      <div className="flex items-center gap-[3px] shrink-0">
        <button
          type="button"
          aria-label={`${label}: уменьшить`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, Number((value - step).toFixed(2))))}
          className="h-[28px] w-[28px] hw-btn text-[13px] font-bold disabled:text-[var(--c-dim)] cursor-pointer"
        >
          -
        </button>
        <span className="h-[28px] min-w-[62px] px-[4px] hw-well text-[var(--c-well-fg)] text-[11px] flex items-center justify-center whitespace-nowrap">
          {format ? format(value) : value}
        </span>
        <button
          type="button"
          aria-label={`${label}: увеличить`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, Number((value + step).toFixed(2))))}
          className="h-[28px] w-[28px] hw-btn text-[13px] font-bold disabled:text-[var(--c-dim)] cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}

interface MeterBarProps {
  value01: number;
  active: boolean;
}

function MeterBar({ value01, active }: MeterBarProps) {
  const pct = Math.max(0, Math.min(100, value01 * 100));
  return (
    <div className="h-[8px] w-full hw-well overflow-hidden">
      <div
        style={{ width: `${pct}%` }}
        className={`h-full ${active ? 'bg-[var(--c-accent)]' : 'bg-[var(--c-line-strong)]'}`}
      />
    </div>
  );
}

interface ContinuousCardProps {
  title: string;
  readout: string;
  ccValue: number;
  config: ContinuousSensorConfig;
  rangeLabel: string;
  rangeMin: number;
  rangeMax: number;
  rangeStep: number;
  statusNote?: string | null;
  onToggle: () => void;
  onUpdate: (patch: Partial<ContinuousSensorConfig>) => void;
}

function ContinuousSensorBlock({
  title,
  readout,
  ccValue,
  config,
  rangeLabel,
  rangeMin,
  rangeMax,
  rangeStep,
  statusNote,
  onToggle,
  onUpdate,
}: ContinuousCardProps) {
  return (
    <section
      className={`hw-panel p-[10px] flex flex-col gap-[6px] ${
        config.enabled ? 'border-[var(--c-accent)]/70' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-[8px] border-b border-[var(--c-line)] pb-[6px]">
        <div className="min-w-0">
          <div className="text-[12px] font-bold text-[var(--c-fg)] flex items-center gap-[6px]">
            <span
              className={`inline-block w-[6px] h-[6px] rounded-[var(--r-led)] shrink-0 ${
                config.enabled ? 'hw-led-on' : 'hw-led-off'
              }`}
            />
            {title}
          </div>
          <div className="text-[10px] text-[var(--c-muted)] mt-[1px]">
            {readout} · CC{config.cc}: {String(ccValue).padStart(3, '0')}
          </div>
        </div>
        <button
          type="button"
          aria-pressed={config.enabled}
          onClick={onToggle}
          className={`h-[30px] min-w-[60px] px-[10px] text-[11px] font-bold cursor-pointer shrink-0 ${
            config.enabled ? 'hw-btn-active' : 'hw-btn'
          }`}
        >
          {config.enabled ? 'ON' : 'OFF'}
        </button>
      </div>

      <MeterBar value01={ccValue / 127} active={config.enabled} />

      {statusNote && (
        <div className="text-[10px] text-[var(--c-amber)]">{statusNote}</div>
      )}

      <div className="grid grid-cols-1 gap-[4px] pt-[2px]">
        <MiniStepper
          label="КАНАЛ"
          value={config.channel}
          min={0}
          max={16}
          format={formatChannel}
          onChange={(channel) => onUpdate({ channel })}
        />
        <MiniStepper
          label="CC"
          value={config.cc}
          min={0}
          max={127}
          format={(v) => `CC ${v}`}
          onChange={(cc) => onUpdate({ cc })}
        />
        <MiniStepper
          label={rangeLabel}
          value={config.range}
          step={rangeStep}
          min={rangeMin}
          max={rangeMax}
          onChange={(range) => onUpdate({ range })}
        />
        <MiniStepper
          label="СГЛАЖ."
          value={config.smoothing}
          step={0.05}
          min={0}
          max={0.95}
          format={(v) => v.toFixed(2)}
          onChange={(smoothing) => onUpdate({ smoothing })}
        />
        <MiniStepper
          label="DEADZONE"
          value={config.deadzone}
          step={0.01}
          min={0}
          max={0.4}
          format={(v) => `${Math.round(v * 100)}%`}
          onChange={(deadzone) => onUpdate({ deadzone })}
        />
        <div className="flex items-center justify-between gap-[6px] min-h-[30px]">
          <span className="text-[11px] text-[var(--c-fg-soft)]">ИНВЕРСИЯ</span>
          <button
            type="button"
            aria-pressed={config.invert}
            onClick={() => onUpdate({ invert: !config.invert })}
            className={`h-[28px] min-w-[68px] px-[8px] text-[11px] font-semibold cursor-pointer ${
              config.invert ? 'hw-btn-active' : 'hw-btn'
            }`}
          >
            {config.invert ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </section>
  );
}

export function SensorsView({
  preset,
  capabilities,
  telemetry,
  onToggleSensor,
  onUpdateContinuous,
  onUpdateHit,
  onUpdateProximity,
  onCalibrateOrientation,
}: SensorsViewProps) {
  const s = preset.sensors;
  const hasAnySensor =
    capabilities.orientation ||
    capabilities.motion ||
    capabilities.proximity ||
    capabilities.ambientLight;

  if (!hasAnySensor) {
    return (
      <div className="h-full w-full p-[6px] hw-chassis flex items-center justify-center">
        <div className="hw-panel p-[16px] text-[12px] text-[var(--c-fg-soft)] text-center max-w-[420px]">
          В этом браузере датчики недоступны. Откройте приложение на телефоне в Chrome по HTTPS.
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="sensors-view"
      className="h-full w-full p-[6px] hw-chassis overflow-y-auto"
    >
      <div className="max-w-[1160px] mx-auto flex flex-col gap-[6px] pb-[6px]">
        {capabilities.orientation && (
          <div className="hw-panel p-[8px] flex flex-wrap items-center justify-between gap-[8px]">
            <div className="text-[11px] text-[var(--c-fg-soft)]">
              ОРИЕНТАЦИЯ (BETA / GAMMA / ALPHA) — работает на всех вкладках при включении
            </div>
            <button
              type="button"
              onClick={onCalibrateOrientation}
              className="h-[32px] px-[12px] hw-btn text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              КАЛИБРОВКА 0°
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[6px]">
          {capabilities.orientation && (
            <>
              <ContinuousSensorBlock
                title="НАКЛОН (PITCH)"
                readout={telemetry.pitchDeg === null ? '—°' : `${telemetry.pitchDeg.toFixed(1)}°`}
                ccValue={telemetry.pitchCc}
                config={s.pitch}
                rangeLabel="ДИАП. (°)"
                rangeMin={10}
                rangeMax={180}
                rangeStep={5}
                statusNote={s.pitch.enabled ? telemetry.orientationStatus : null}
                onToggle={() => onToggleSensor('pitch')}
                onUpdate={(patch) => onUpdateContinuous('pitch', patch)}
              />
              <ContinuousSensorBlock
                title="КРЕН (ROLL)"
                readout={telemetry.rollDeg === null ? '—°' : `${telemetry.rollDeg.toFixed(1)}°`}
                ccValue={telemetry.rollCc}
                config={s.roll}
                rangeLabel="ДИАП. (°)"
                rangeMin={10}
                rangeMax={180}
                rangeStep={5}
                statusNote={s.roll.enabled ? telemetry.orientationStatus : null}
                onToggle={() => onToggleSensor('roll')}
                onUpdate={(patch) => onUpdateContinuous('roll', patch)}
              />
              <ContinuousSensorBlock
                title="ПОВОРОТ (YAW)"
                readout={telemetry.yawDeg === null ? '—°' : `${telemetry.yawDeg.toFixed(1)}°`}
                ccValue={telemetry.yawCc}
                config={s.yaw}
                rangeLabel="ДИАП. (°)"
                rangeMin={15}
                rangeMax={180}
                rangeStep={5}
                statusNote={s.yaw.enabled ? telemetry.orientationStatus : null}
                onToggle={() => onToggleSensor('yaw')}
                onUpdate={(patch) => onUpdateContinuous('yaw', patch)}
              />
            </>
          )}

          {capabilities.motion && (
            <>
              <ContinuousSensorBlock
                title="ТРЯСКА (SHAKE)"
                readout={`${telemetry.shakeMag.toFixed(1)} m/s²`}
                ccValue={telemetry.shakeCc}
                config={s.shake}
                rangeLabel="МАКС (m/s²)"
                rangeMin={5}
                rangeMax={50}
                rangeStep={1}
                statusNote={s.shake.enabled ? telemetry.motionStatus : null}
                onToggle={() => onToggleSensor('shake')}
                onUpdate={(patch) => onUpdateContinuous('shake', patch)}
              />

              <section
                className={`p-[10px] flex flex-col gap-[6px] ${
                  telemetry.hitFlashing
                    ? 'hw-pad-held border border-[var(--c-accent)] rounded-[var(--r-panel)]'
                    : `hw-panel ${s.hit.enabled ? 'border-[var(--c-accent)]/70' : ''}`
                }`}
              >
                <div className="flex items-center justify-between gap-[8px] border-b border-[var(--c-line)] pb-[6px]">
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold text-[var(--c-fg)] flex items-center gap-[6px]">
                      <span
                        className={`inline-block w-[6px] h-[6px] rounded-[var(--r-led)] shrink-0 ${
                          telemetry.hitFlashing
                            ? 'hw-led-amber'
                            : s.hit.enabled
                              ? 'hw-led-on'
                              : 'hw-led-off'
                        }`}
                      />
                      УДАР → НОТА
                    </div>
                    <div className="text-[10px] text-[var(--c-muted)] mt-[1px]">
                      {telemetry.hitPeak.toFixed(1)} m/s² · VEL {telemetry.lastHitVelocity}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-pressed={s.hit.enabled}
                    onClick={() => onToggleSensor('hit')}
                    className={`h-[30px] min-w-[60px] px-[10px] text-[11px] font-bold cursor-pointer shrink-0 ${
                      s.hit.enabled ? 'hw-btn-active' : 'hw-btn'
                    }`}
                  >
                    {s.hit.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <MeterBar
                  value01={Math.min(1, telemetry.hitPeak / Math.max(20, s.hit.threshold * 2))}
                  active={s.hit.enabled}
                />

                {s.hit.enabled && telemetry.motionStatus && (
                  <div className="text-[10px] text-[var(--c-amber)]">{telemetry.motionStatus}</div>
                )}

                <div className="grid grid-cols-1 gap-[4px] pt-[2px]">
                  <MiniStepper
                    label="КАНАЛ"
                    value={s.hit.channel}
                    min={0}
                    max={16}
                    format={formatChannel}
                    onChange={(channel) => onUpdateHit({ channel })}
                  />
                  <MiniStepper
                    label="НОТА"
                    value={s.hit.note}
                    min={0}
                    max={127}
                    format={(v) => `${noteName(v)} (${v})`}
                    onChange={(note) => onUpdateHit({ note })}
                  />
                  <MiniStepper
                    label="ПОРОГ (m/s²)"
                    value={s.hit.threshold}
                    step={1}
                    min={4}
                    max={45}
                    onChange={(threshold) => onUpdateHit({ threshold })}
                  />
                  <MiniStepper
                    label="ПАУЗА (ms)"
                    value={s.hit.cooldownMs}
                    step={10}
                    min={30}
                    max={600}
                    onChange={(cooldownMs) => onUpdateHit({ cooldownMs })}
                  />
                  <MiniStepper
                    label="ДЛИТ. (ms)"
                    value={s.hit.gateMs}
                    step={10}
                    min={20}
                    max={500}
                    onChange={(gateMs) => onUpdateHit({ gateMs })}
                  />
                </div>
              </section>
            </>
          )}

          {capabilities.proximity && (
            <section
              className={`hw-panel p-[10px] flex flex-col gap-[6px] ${
                s.proximity.enabled ? 'border-[var(--c-accent)]/70' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-[8px] border-b border-[var(--c-line)] pb-[6px]">
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-[var(--c-fg)] flex items-center gap-[6px]">
                    <span
                      className={`inline-block w-[6px] h-[6px] rounded-[var(--r-led)] shrink-0 ${
                        s.proximity.enabled ? 'hw-led-on' : 'hw-led-off'
                      }`}
                    />
                    ПРИБЛИЖЕНИЕ
                  </div>
                  <div className="text-[10px] text-[var(--c-muted)] mt-[1px]">
                    {telemetry.proximityNear === null
                      ? '—'
                      : telemetry.proximityNear
                        ? 'БЛИЗКО'
                        : 'ДАЛЕКО'}{' '}
                    · CC{s.proximity.cc}: {String(telemetry.proximityCc).padStart(3, '0')}
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={s.proximity.enabled}
                  onClick={() => onToggleSensor('proximity')}
                  className={`h-[30px] min-w-[60px] px-[10px] text-[11px] font-bold cursor-pointer shrink-0 ${
                    s.proximity.enabled ? 'hw-btn-active' : 'hw-btn'
                  }`}
                >
                  {s.proximity.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <MeterBar value01={telemetry.proximityCc / 127} active={s.proximity.enabled} />

              {s.proximity.enabled && telemetry.proximityStatus && (
                <div className="text-[10px] text-[var(--c-amber)]">{telemetry.proximityStatus}</div>
              )}

              <div className="grid grid-cols-1 gap-[4px] pt-[2px]">
                <MiniStepper
                  label="КАНАЛ"
                  value={s.proximity.channel}
                  min={0}
                  max={16}
                  format={formatChannel}
                  onChange={(channel) => onUpdateProximity({ channel })}
                />
                <MiniStepper
                  label="CC"
                  value={s.proximity.cc}
                  min={0}
                  max={127}
                  format={(v) => `CC ${v}`}
                  onChange={(cc) => onUpdateProximity({ cc })}
                />
                <div className="flex items-center justify-between gap-[6px] min-h-[30px]">
                  <span className="text-[11px] text-[var(--c-fg-soft)]">ИНВЕРСИЯ</span>
                  <button
                    type="button"
                    aria-pressed={s.proximity.invert}
                    onClick={() => onUpdateProximity({ invert: !s.proximity.invert })}
                    className={`h-[28px] min-w-[68px] px-[8px] text-[11px] font-semibold cursor-pointer ${
                      s.proximity.invert ? 'hw-btn-active' : 'hw-btn'
                    }`}
                  >
                    {s.proximity.invert ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </section>
          )}

          {capabilities.ambientLight && (
            <ContinuousSensorBlock
              title="СВЕТ (LUX)"
              readout={telemetry.lightLux === null ? '— lx' : `${Math.round(telemetry.lightLux)} lx`}
              ccValue={telemetry.lightCc}
              config={s.ambientLight}
              rangeLabel="МАКС (lx)"
              rangeMin={50}
              rangeMax={10000}
              rangeStep={50}
              statusNote={s.ambientLight.enabled ? telemetry.lightStatus : null}
              onToggle={() => onToggleSensor('ambientLight')}
              onUpdate={(patch) => onUpdateContinuous('ambientLight', patch)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
