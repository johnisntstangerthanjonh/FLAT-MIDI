export type GridDivision = '1/4' | '1/8' | '1/8T' | '1/16' | '1/16T' | '1/32';

export type ArpPattern = 'up' | 'down' | 'up-down' | 'random';

export const DIVISION_OPTIONS: GridDivision[] = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32'];

export function divisionMs(bpm: number, division: GridDivision): number {
  const safeBpm = Math.max(30, Math.min(300, Number.isFinite(bpm) ? bpm : 120));
  const beatMs = 60000 / safeBpm;
  switch (division) {
    case '1/4':
      return beatMs;
    case '1/8':
      return beatMs / 2;
    case '1/8T':
      return beatMs / 3;
    case '1/16':
      return beatMs / 4;
    case '1/16T':
      return beatMs / 6;
    case '1/32':
      return beatMs / 8;
  }
}

export function buildArpSequence(
  heldNotes: number[],
  pattern: ArpPattern,
  octaves: number
): number[] {
  if (heldNotes.length === 0) return [];
  const sorted = Array.from(new Set(heldNotes)).sort((a, b) => a - b);
  const safeOct = Math.max(1, Math.min(3, Math.round(octaves)));

  const expanded: number[] = [];
  for (let oct = 0; oct < safeOct; oct++) {
    for (const n of sorted) {
      const candidate = n + oct * 12;
      if (candidate >= 0 && candidate <= 127) {
        expanded.push(candidate);
      }
    }
  }

  if (expanded.length <= 1) return expanded;

  if (pattern === 'down') {
    return expanded.slice().reverse();
  }
  if (pattern === 'up-down') {
    const middle = expanded.slice(1, -1).reverse();
    return [...expanded, ...middle];
  }
  return expanded;
}

export function pickNextArpNote(
  sequence: number[],
  stepIndex: number,
  pattern: ArpPattern,
  rand: () => number = Math.random
): number | null {
  if (sequence.length === 0) return null;
  if (pattern === 'random') {
    const idx = Math.floor(rand() * sequence.length);
    return sequence[Math.max(0, Math.min(sequence.length - 1, idx))];
  }
  return sequence[((stepIndex % sequence.length) + sequence.length) % sequence.length];
}

export interface ArpFeelParams {
  bpm: number;
  division: GridDivision;
  stepIndex: number;
  swing: number; // 0..0.6
  gatePct: number; // 20..95
  gateRndPct: number; // 0..30
  velocity: number; // 1..127
  velRnd: number; // 0..50
  timeRndMs: number; // 0..25
  probability: number; // 10..100
}

export interface ArpStepFeelResult {
  trigger: boolean;
  intervalMs: number;
  gateMs: number;
  velocity: number;
}

export function computeArpStepFeel(
  params: ArpFeelParams,
  rand: () => number = Math.random
): ArpStepFeelResult {
  const base = divisionMs(params.bpm, params.division);
  const safeSwing = Math.max(0, Math.min(0.6, Number.isFinite(params.swing) ? params.swing : 0));
  const swingOffset = base * (safeSwing * 0.5);
  const swung = params.stepIndex % 2 === 0 ? base + swingOffset : base - swingOffset;
  const safeTimeRnd = Math.max(0, Math.min(25, params.timeRndMs || 0));
  const timeJitter = safeTimeRnd > 0 ? (rand() * 2 - 1) * safeTimeRnd : 0;
  const intervalMs = Math.max(20, Math.round(swung + timeJitter));

  const safeProb = Math.max(10, Math.min(100, params.probability || 100));
  const trigger = safeProb >= 100 ? true : rand() * 100 < safeProb;

  const safeGateRnd = Math.max(0, Math.min(30, params.gateRndPct || 0));
  const gateJitter = safeGateRnd > 0 ? (rand() * 2 - 1) * safeGateRnd : 0;
  const effGatePct = Math.max(15, Math.min(98, params.gatePct + gateJitter));
  const gateMs = Math.max(18, Math.round(intervalMs * (effGatePct / 100)));

  const safeVel = Math.max(1, Math.min(127, params.velocity || 100));
  const safeVelRnd = Math.max(0, Math.min(50, params.velRnd || 0));
  const velJitter = safeVelRnd > 0 ? Math.round((rand() * 2 - 1) * safeVelRnd) : 0;
  const velocity = Math.max(1, Math.min(127, safeVel + velJitter));

  return { trigger, intervalMs, gateMs, velocity };
}
