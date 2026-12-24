export interface SequencerTrack {
  label: string;
  note: number;
  channel: number; // 0 = global, 1..16 explicit
  velocity: number;
  muted: boolean;
  steps: boolean[]; // length 16
  velocities: number[]; // length 16, each 1..127
}

export interface SequencerPreset {
  length: 8 | 16;
  swing: number; // 0..0.6
  timeRndMs: number; // 0..25
  velRnd: number; // 0..50
  probability: number; // 10..100
  tracks: SequencerTrack[];
}

function fillVel(v: number): number[] {
  return Array<number>(16).fill(Math.max(1, Math.min(127, Math.round(v))));
}

export function createDefaultSequencerPreset(): SequencerPreset {
  const empty = () => Array<boolean>(16).fill(false);
  const kick = empty();
  kick[0] = true; kick[4] = true; kick[8] = true; kick[12] = true;

  const snare = empty();
  snare[4] = true; snare[12] = true;

  const chh = empty();
  for (let i = 0; i < 16; i += 2) chh[i] = true;
  const chhVel = fillVel(86);
  chhVel[0] = 112; chhVel[4] = 104; chhVel[8] = 112; chhVel[12] = 104;

  const clap = empty();
  clap[12] = true;

  return {
    length: 16,
    swing: 0,
    timeRndMs: 0,
    velRnd: 0,
    probability: 100,
    tracks: [
      { label: 'KICK', note: 36, channel: 10, velocity: 118, muted: false, steps: kick, velocities: fillVel(118) },
      { label: 'SNARE', note: 38, channel: 10, velocity: 108, muted: false, steps: snare, velocities: fillVel(108) },
      { label: 'CLAP', note: 39, channel: 10, velocity: 100, muted: false, steps: clap, velocities: fillVel(100) },
      { label: 'CHH', note: 42, channel: 10, velocity: 86, muted: false, steps: chh, velocities: chhVel },
      { label: 'OHH', note: 46, channel: 10, velocity: 90, muted: false, steps: empty(), velocities: fillVel(90) },
      { label: 'TOM', note: 45, channel: 10, velocity: 102, muted: false, steps: empty(), velocities: fillVel(102) },
      { label: 'RIM', note: 37, channel: 10, velocity: 95, muted: false, steps: empty(), velocities: fillVel(95) },
      { label: 'CRASH', note: 49, channel: 10, velocity: 105, muted: false, steps: empty(), velocities: fillVel(105) },
    ],
  };
}

export function cloneSequencerPreset(seq: SequencerPreset): SequencerPreset {
  return {
    length: seq.length,
    swing: seq.swing,
    timeRndMs: typeof seq.timeRndMs === 'number' ? seq.timeRndMs : 0,
    velRnd: typeof seq.velRnd === 'number' ? seq.velRnd : 0,
    probability: typeof seq.probability === 'number' ? seq.probability : 100,
    tracks: seq.tracks.map((t) => ({
      ...t,
      steps: t.steps.slice(0, 16),
      velocities:
        Array.isArray(t.velocities) && t.velocities.length === 16
          ? t.velocities.slice(0, 16)
          : fillVel(t.velocity),
    })),
  };
}

/**
 * Returns delay in ms until next 16th-note step, applying swing to odd/even pairs.
 */
export function stepIntervalMs(bpm: number, stepIndex: number, swing: number): number {
  const safeBpm = Math.max(30, Math.min(300, Number.isFinite(bpm) ? bpm : 120));
  const baseSixteenth = 60000 / safeBpm / 4;
  const safeSwing = Math.max(0, Math.min(0.6, swing));
  const offset = baseSixteenth * (safeSwing * 0.5);
  return stepIndex % 2 === 0 ? baseSixteenth + offset : Math.max(20, baseSixteenth - offset);
}

export function computeSeqStepTimingMs(
  bpm: number,
  stepIndex: number,
  swing: number,
  timeRndMs: number,
  rand: () => number = Math.random
): number {
  const base = stepIntervalMs(bpm, stepIndex, swing);
  const safeRnd = Math.max(0, Math.min(25, timeRndMs || 0));
  const jitter = safeRnd > 0 ? (rand() * 2 - 1) * safeRnd : 0;
  return Math.max(20, Math.round(base + jitter));
}

export function computeSeqHit(
  track: SequencerTrack,
  stepIndex: number,
  velRnd: number,
  probability: number,
  rand: () => number = Math.random
): { trigger: boolean; velocity: number } {
  const safeProb = Math.max(10, Math.min(100, probability || 100));
  const trigger = safeProb >= 100 ? true : rand() * 100 < safeProb;
  const baseVel = track.velocities?.[stepIndex] ?? track.velocity ?? 100;
  const safeVelRnd = Math.max(0, Math.min(50, velRnd || 0));
  const jitter = safeVelRnd > 0 ? Math.round((rand() * 2 - 1) * safeVelRnd) : 0;
  const velocity = Math.max(1, Math.min(127, Math.round(baseVel + jitter)));
  return { trigger, velocity };
}
