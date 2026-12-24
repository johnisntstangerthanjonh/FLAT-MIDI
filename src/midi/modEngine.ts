import { clamp7 } from './protocol';

export type ModWaveform =
  | 'sine'
  | 'tri'
  | 'saw_up'
  | 'saw_down'
  | 'square'
  | 'sh'
  | 'drift';

export type ModDivision = '4/1' | '2/1' | '1/1' | '1/2' | '1/4' | '1/8' | '1/16' | '1/8T';

export const MOD_WAVEFORMS: { id: ModWaveform; label: string }[] = [
  { id: 'sine', label: 'SIN' },
  { id: 'tri', label: 'TRI' },
  { id: 'saw_up', label: 'SAW↑' },
  { id: 'saw_down', label: 'SAW↓' },
  { id: 'square', label: 'SQR' },
  { id: 'sh', label: 'S&H' },
  { id: 'drift', label: 'DRF' },
];

export const MOD_DIVISIONS: ModDivision[] = [
  '4/1',
  '2/1',
  '1/1',
  '1/2',
  '1/4',
  '1/8',
  '1/16',
  '1/8T',
];

export const MOD_CC_SHORTCUTS: { label: string; cc: number }[] = [
  { label: 'CUT', cc: 74 },
  { label: 'RES', cc: 71 },
  { label: 'MOD', cc: 1 },
  { label: 'PAN', cc: 10 },
  { label: 'VOL', cc: 7 },
  { label: 'REV', cc: 91 },
];

export interface ModSlotConfig {
  id: number;
  label: string;
  enabled: boolean;
  waveform: ModWaveform;
  division: ModDivision;
  channel: number; // 0 = global, 1..16
  cc: number; // 0..127
  depthPct: number; // 0..100
  offset: number; // 0..127 (center)
  phaseDeg: number; // 0..360
  smoothing: number; // 0..0.95
}

export interface ModMatrixPreset {
  masterRun: boolean;
  morphRateX: number; // 0.25..4.0 (macro multiplier from X-Y morph pad)
  morphDepthY: number; // 0..1.5 (macro multiplier from X-Y morph pad)
  slots: ModSlotConfig[];
}

export function createDefaultModPreset(): ModMatrixPreset {
  return {
    masterRun: false,
    morphRateX: 1,
    morphDepthY: 1,
    slots: [
      {
        id: 0,
        label: 'LFO 1',
        enabled: true,
        waveform: 'sine',
        division: '1/1',
        channel: 0,
        cc: 74,
        depthPct: 65,
        offset: 64,
        phaseDeg: 0,
        smoothing: 0.2,
      },
      {
        id: 1,
        label: 'LFO 2',
        enabled: false,
        waveform: 'tri',
        division: '1/2',
        channel: 0,
        cc: 71,
        depthPct: 45,
        offset: 56,
        phaseDeg: 90,
        smoothing: 0.15,
      },
      {
        id: 2,
        label: 'LFO 3',
        enabled: false,
        waveform: 'sh',
        division: '1/8',
        channel: 0,
        cc: 10,
        depthPct: 70,
        offset: 64,
        phaseDeg: 0,
        smoothing: 0.1,
      },
      {
        id: 3,
        label: 'LFO 4',
        enabled: false,
        waveform: 'drift',
        division: '2/1',
        channel: 0,
        cc: 91,
        depthPct: 50,
        offset: 48,
        phaseDeg: 180,
        smoothing: 0.55,
      },
    ],
  };
}

export function cloneModPreset(mod: ModMatrixPreset): ModMatrixPreset {
  return {
    masterRun: mod.masterRun,
    morphRateX: mod.morphRateX,
    morphDepthY: mod.morphDepthY,
    slots: mod.slots.map((s) => ({ ...s })),
  };
}

export function isValidModPreset(value: unknown): value is ModMatrixPreset {
  if (!value || typeof value !== 'object') return false;
  const m = value as Record<string, unknown>;
  if (
    typeof m.masterRun !== 'boolean' ||
    typeof m.morphRateX !== 'number' ||
    m.morphRateX < 0.25 ||
    m.morphRateX > 4 ||
    typeof m.morphDepthY !== 'number' ||
    m.morphDepthY < 0 ||
    m.morphDepthY > 1.5 ||
    !Array.isArray(m.slots) ||
    m.slots.length !== 4
  ) {
    return false;
  }
  const validWaves = new Set<string>(MOD_WAVEFORMS.map((w) => w.id));
  const validDivs = new Set<string>(MOD_DIVISIONS);
  const isInt = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

  return m.slots.every((raw) => {
    if (!raw || typeof raw !== 'object') return false;
    const s = raw as Record<string, unknown>;
    return (
      isInt(s.id, 0, 3) &&
      typeof s.label === 'string' &&
      s.label.length <= 10 &&
      typeof s.enabled === 'boolean' &&
      typeof s.waveform === 'string' &&
      validWaves.has(s.waveform) &&
      typeof s.division === 'string' &&
      validDivs.has(s.division) &&
      isInt(s.channel, 0, 16) &&
      isInt(s.cc, 0, 127) &&
      isInt(s.depthPct, 0, 100) &&
      isInt(s.offset, 0, 127) &&
      isInt(s.phaseDeg, 0, 360) &&
      typeof s.smoothing === 'number' &&
      s.smoothing >= 0 &&
      s.smoothing <= 0.95
    );
  });
}

/**
 * Duration of one full LFO cycle in beats.
 */
export function divisionBeats(division: ModDivision): number {
  switch (division) {
    case '4/1':
      return 16;
    case '2/1':
      return 8;
    case '1/1':
      return 4;
    case '1/2':
      return 2;
    case '1/4':
      return 1;
    case '1/8':
      return 0.5;
    case '1/16':
      return 0.25;
    case '1/8T':
      return 1 / 3;
  }
}

/**
 * Deterministic pseudo-random in [-1, 1] for S&H / Drift oscilloscope preview.
 */
export function pseudoRandomBipolar(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Evaluate bipolar waveform value in [-1, 1] at normalized phase [0, 1).
 * For 'sh' and 'drift', pass an explicit held/current random sample when running live.
 */
export function evaluateModWaveform(
  waveform: ModWaveform,
  phase01: number,
  randomSample?: number
): number {
  const p = ((phase01 % 1) + 1) % 1;
  switch (waveform) {
    case 'sine':
      return Math.sin(p * Math.PI * 2);
    case 'tri':
      return p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4;
    case 'saw_up':
      return p * 2 - 1;
    case 'saw_down':
      return 1 - p * 2;
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'sh': {
      if (randomSample !== undefined) return Math.max(-1, Math.min(1, randomSample));
      const step = Math.floor(p * 8);
      return pseudoRandomBipolar(step + 1);
    }
    case 'drift': {
      if (randomSample !== undefined) return Math.max(-1, Math.min(1, randomSample));
      const seg = p * 4;
      const i0 = Math.floor(seg);
      const frac = seg - i0;
      const smooth = frac * frac * (3 - 2 * frac);
      const a = pseudoRandomBipolar((i0 % 4) + 11);
      const b = pseudoRandomBipolar(((i0 + 1) % 4) + 11);
      return a + (b - a) * smooth;
    }
  }
}

export interface ModSlotRuntimeState {
  phase01: number; // 0..1
  lastCycleStep: number;
  heldSample: number;
  driftTarget: number;
  smoothedBipolar: number;
  lastSentCc: number | null;
}

export function createInitialModRuntimeState(): ModSlotRuntimeState[] {
  return Array.from({ length: 4 }, () => ({
    phase01: 0,
    lastCycleStep: -1,
    heldSample: 0,
    driftTarget: 0,
    smoothedBipolar: 0,
    lastSentCc: null,
  }));
}

export interface ModStepResult {
  ccValue: number;
  shouldSend: boolean;
  phase01: number;
  bipolar: number;
}

/**
 * Advance one modulation slot by dtMs and compute its next MIDI CC value.
 */
export function computeModStep(
  slot: ModSlotConfig,
  runtime: ModSlotRuntimeState,
  dtMs: number,
  bpm: number,
  morphRateX: number,
  morphDepthY: number,
  randFn: () => number = Math.random
): ModStepResult {
  const safeBpm = Math.max(40, Math.min(240, bpm));
  const beatMs = 60000 / safeBpm;
  const cycleMs = Math.max(40, (beatMs * divisionBeats(slot.division)) / Math.max(0.25, morphRateX));
  const nextPhase = (runtime.phase01 + Math.max(0, dtMs) / cycleMs) % 1;
  runtime.phase01 = nextPhase;

  const effectivePhase = (nextPhase + slot.phaseDeg / 360) % 1;

  // Step-triggered random for S&H (4 steps per cycle) and Drift (smooth walk)
  if (slot.waveform === 'sh') {
    const step = Math.floor(effectivePhase * 4);
    if (step !== runtime.lastCycleStep) {
      runtime.lastCycleStep = step;
      runtime.heldSample = randFn() * 2 - 1;
    }
  } else if (slot.waveform === 'drift') {
    const step = Math.floor(effectivePhase * 2);
    if (step !== runtime.lastCycleStep) {
      runtime.lastCycleStep = step;
      runtime.driftTarget = randFn() * 2 - 1;
    }
    const alpha = Math.max(0.02, Math.min(0.4, dtMs / (cycleMs * 0.28)));
    runtime.heldSample += (runtime.driftTarget - runtime.heldSample) * alpha;
  }

  const rawBipolar = evaluateModWaveform(
    slot.waveform,
    effectivePhase,
    slot.waveform === 'sh' || slot.waveform === 'drift' ? runtime.heldSample : undefined
  );

  const smoothAlpha = 1 - Math.max(0, Math.min(0.95, slot.smoothing));
  runtime.smoothedBipolar += (rawBipolar - runtime.smoothedBipolar) * smoothAlpha;

  const effectiveDepth = Math.max(0, Math.min(1.5, (slot.depthPct / 100) * morphDepthY));
  const rawCc = slot.offset + runtime.smoothedBipolar * 63.5 * effectiveDepth;
  const ccValue = clamp7(rawCc);
  const shouldSend = runtime.lastSentCc !== ccValue;
  if (shouldSend) {
    runtime.lastSentCc = ccValue;
  }

  return {
    ccValue,
    shouldSend,
    phase01: effectivePhase,
    bipolar: runtime.smoothedBipolar,
  };
}

/**
 * Generate an SVG polyline points string for the OLED oscilloscope.
 */
export function buildModWaveformPoints(
  slot: ModSlotConfig,
  morphDepthY: number,
  width: number,
  height: number,
  samples = 64
): string {
  const padY = 4;
  const usableH = Math.max(4, height - padY * 2);
  const depth = Math.max(0, Math.min(1.5, (slot.depthPct / 100) * morphDepthY));
  const pts: string[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = (t + slot.phaseDeg / 360) % 1;
    const wave = evaluateModWaveform(slot.waveform, p);
    const val = Math.max(0, Math.min(127, slot.offset + wave * 63.5 * depth));
    const x = (t * width).toFixed(1);
    const y = (padY + (1 - val / 127) * usableH).toFixed(1);
    pts.push(`${x},${y}`);
  }
  return pts.join(' ');
}
