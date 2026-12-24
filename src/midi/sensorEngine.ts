import { buildCC, buildNoteOn, clamp7, type MidiBytes } from './protocol';

export interface ContinuousSensorConfig {
  enabled: boolean;
  /** 0 = follow globalChannel, 1..16 = explicit MIDI channel */
  channel: number;
  cc: number;
  /** Scaling range in native units (degrees for tilt/yaw, m/s^2 for shake, lux for light) */
  range: number;
  /** 0..0.95 EMA smoothing factor (0 = instant, higher = smoother) */
  smoothing: number;
  /** 0..0.3 normalized deadzone around 0/center or value change threshold */
  deadzone: number;
  invert: boolean;
}

export interface HitSensorConfig {
  enabled: boolean;
  /** 0 = follow globalChannel, 1..16 = explicit MIDI channel */
  channel: number;
  note: number;
  /** Linear acceleration magnitude threshold in m/s^2 */
  threshold: number;
  /** Minimum ms between consecutive hits */
  cooldownMs: number;
  /** Gate length in ms before automatic Note Off */
  gateMs: number;
}

export interface ProximitySensorConfig {
  enabled: boolean;
  /** 0 = follow globalChannel, 1..16 = explicit MIDI channel */
  channel: number;
  cc: number;
  invert: boolean;
}

export interface SensorsPreset {
  pitch: ContinuousSensorConfig;
  roll: ContinuousSensorConfig;
  yaw: ContinuousSensorConfig;
  shake: ContinuousSensorConfig;
  hit: HitSensorConfig;
  proximity: ProximitySensorConfig;
  ambientLight: ContinuousSensorConfig;
}

export const DEFAULT_SENSORS_PRESET: SensorsPreset = {
  pitch: {
    enabled: false,
    channel: 0,
    cc: 1,
    range: 45,
    smoothing: 0.35,
    deadzone: 0.03,
    invert: false,
  },
  roll: {
    enabled: false,
    channel: 0,
    cc: 74,
    range: 45,
    smoothing: 0.35,
    deadzone: 0.03,
    invert: false,
  },
  yaw: {
    enabled: false,
    channel: 0,
    cc: 10,
    range: 90,
    smoothing: 0.35,
    deadzone: 0.03,
    invert: false,
  },
  shake: {
    enabled: false,
    channel: 0,
    cc: 71,
    range: 20,
    smoothing: 0.45,
    deadzone: 0.05,
    invert: false,
  },
  hit: {
    enabled: false,
    channel: 10,
    note: 36,
    threshold: 14,
    cooldownMs: 120,
    gateMs: 90,
  },
  proximity: {
    enabled: false,
    channel: 0,
    cc: 64,
    invert: false,
  },
  ambientLight: {
    enabled: false,
    channel: 0,
    cc: 11,
    range: 1000,
    smoothing: 0.5,
    deadzone: 0.02,
    invert: false,
  },
};

export function cloneSensorsPreset(s: SensorsPreset): SensorsPreset {
  return {
    pitch: { ...s.pitch },
    roll: { ...s.roll },
    yaw: { ...s.yaw },
    shake: { ...s.shake },
    hit: { ...s.hit },
    proximity: { ...s.proximity },
    ambientLight: { ...s.ambientLight },
  };
}

/** Wraps angular difference into [-180, 180] so calibration around 0/360 never jumps. */
export function wrapAngleDelta(currentDeg: number, zeroDeg: number): number {
  let delta = currentDeg - zeroDeg;
  while (delta > 180) delta -= 360;
  while (delta < -180) delta += 360;
  return delta;
}

/**
 * Normalizes a bipolar angle delta in [-range, +range] to [0, 1],
 * applying deadzone around the neutral center (0).
 */
export function normalizeAngle(deltaDeg: number, rangeDeg: number, deadzone: number): number {
  const safeRange = Math.max(5, rangeDeg);
  let norm = Math.max(-1, Math.min(1, deltaDeg / safeRange));
  const safeDz = Math.max(0, Math.min(0.4, deadzone));
  if (Math.abs(norm) <= safeDz) {
    norm = 0;
  } else {
    const sign = norm < 0 ? -1 : 1;
    norm = sign * ((Math.abs(norm) - safeDz) / (1 - safeDz));
  }
  return (norm + 1) / 2;
}

/**
 * Normalizes a unipolar reading (e.g. shake acceleration or ambient lux) in [0, range] to [0, 1],
 * zeroing values below the deadzone.
 */
export function normalizeUnipolar(value: number, range: number, deadzone: number): number {
  const safeRange = Math.max(1, range);
  let norm = Math.max(0, Math.min(1, value / safeRange));
  const safeDz = Math.max(0, Math.min(0.4, deadzone));
  if (norm <= safeDz) return 0;
  return (norm - safeDz) / (1 - safeDz);
}

export interface ContinuousState {
  smoothed: number;
  lastCc: number | null;
}

export function stepContinuousCc(
  rawNorm01: number,
  cfg: ContinuousSensorConfig,
  channel: number,
  state: ContinuousState
): { nextState: ContinuousState; cc: number; message: MidiBytes | null } {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(rawNorm01) ? rawNorm01 : 0));
  const target = cfg.invert ? 1 - clamped : clamped;
  const alpha = 1 - Math.max(0, Math.min(0.95, cfg.smoothing));
  const smoothed = state.lastCc === null ? target : state.smoothed + (target - state.smoothed) * alpha;
  const cc = clamp7(smoothed * 127);

  if (!cfg.enabled || cc === state.lastCc) {
    return {
      nextState: { smoothed, lastCc: cfg.enabled ? cc : state.lastCc },
      cc,
      message: null,
    };
  }

  return {
    nextState: { smoothed, lastCc: cc },
    cc,
    message: buildCC(channel, cfg.cc, cc),
  };
}

export function evaluateHit(
  magnitude: number,
  nowMs: number,
  lastTriggerMs: number,
  cfg: HitSensorConfig,
  channel: number
): { triggered: boolean; velocity: number; message: MidiBytes | null } {
  if (!cfg.enabled || !Number.isFinite(magnitude)) {
    return { triggered: false, velocity: 0, message: null };
  }
  const threshold = Math.max(2, cfg.threshold);
  if (magnitude < threshold || nowMs - lastTriggerMs < cfg.cooldownMs) {
    return { triggered: false, velocity: 0, message: null };
  }
  // Map acceleration above threshold into velocity 32..127
  const excess = Math.min(1, (magnitude - threshold) / Math.max(8, threshold * 1.5));
  const velocity = Math.max(1, clamp7(32 + excess * (127 - 32)));
  return {
    triggered: true,
    velocity,
    message: buildNoteOn(channel, cfg.note, velocity),
  };
}

export function mapProximityBinary(
  isNear: boolean,
  cfg: ProximitySensorConfig,
  channel: number,
  lastCc: number | null
): { cc: number; message: MidiBytes | null } {
  const rawVal = isNear ? 127 : 0;
  const cc = cfg.invert ? 127 - rawVal : rawVal;
  if (!cfg.enabled || cc === lastCc) {
    return { cc, message: null };
  }
  return {
    cc,
    message: buildCC(channel, cfg.cc, cc),
  };
}

export function isValidContinuousConfig(raw: unknown): raw is ContinuousSensorConfig {
  if (typeof raw !== 'object' || raw === null) return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.enabled === 'boolean' &&
    typeof o.channel === 'number' && Number.isInteger(o.channel) && o.channel >= 0 && o.channel <= 16 &&
    typeof o.cc === 'number' && Number.isInteger(o.cc) && o.cc >= 0 && o.cc <= 127 &&
    typeof o.range === 'number' && Number.isFinite(o.range) && o.range >= 1 && o.range <= 100000 &&
    typeof o.smoothing === 'number' && Number.isFinite(o.smoothing) && o.smoothing >= 0 && o.smoothing <= 0.95 &&
    typeof o.deadzone === 'number' && Number.isFinite(o.deadzone) && o.deadzone >= 0 && o.deadzone <= 0.4 &&
    typeof o.invert === 'boolean'
  );
}

export function isValidHitConfig(raw: unknown): raw is HitSensorConfig {
  if (typeof raw !== 'object' || raw === null) return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.enabled === 'boolean' &&
    typeof o.channel === 'number' && Number.isInteger(o.channel) && o.channel >= 0 && o.channel <= 16 &&
    typeof o.note === 'number' && Number.isInteger(o.note) && o.note >= 0 && o.note <= 127 &&
    typeof o.threshold === 'number' && Number.isFinite(o.threshold) && o.threshold >= 2 && o.threshold <= 60 &&
    typeof o.cooldownMs === 'number' && Number.isInteger(o.cooldownMs) && o.cooldownMs >= 30 && o.cooldownMs <= 1000 &&
    typeof o.gateMs === 'number' && Number.isInteger(o.gateMs) && o.gateMs >= 20 && o.gateMs <= 1000
  );
}

export function isValidProximityConfig(raw: unknown): raw is ProximitySensorConfig {
  if (typeof raw !== 'object' || raw === null) return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.enabled === 'boolean' &&
    typeof o.channel === 'number' && Number.isInteger(o.channel) && o.channel >= 0 && o.channel <= 16 &&
    typeof o.cc === 'number' && Number.isInteger(o.cc) && o.cc >= 0 && o.cc <= 127 &&
    typeof o.invert === 'boolean'
  );
}
