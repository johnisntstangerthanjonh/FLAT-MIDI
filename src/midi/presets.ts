import type { VelocityMode } from './protocol';
import type { ArpPattern, GridDivision } from './arpEngine';
import type { ChordQuality, ScaleId } from './chords';
import {
  DEFAULT_SENSORS_PRESET,
  cloneSensorsPreset,
  isValidContinuousConfig,
  isValidHitConfig,
  isValidProximityConfig,
  type SensorsPreset,
} from './sensorEngine';
import {
  BUTTON_COUNT,
  cloneButtonsPreset,
  createDefaultButtonsPreset,
  isValidButtonConfig,
  type HardwareButtonConfig,
} from './buttons';
import {
  cloneModPreset,
  createDefaultModPreset,
  isValidModPreset,
  type ModMatrixPreset,
} from './modEngine';
import {
  cloneSequencerPreset,
  createDefaultSequencerPreset,
  type SequencerPreset,
} from './sequencer';

export interface FaderConfig {
  cc: number;
  /** 0 = follow globalChannel, 1..16 = explicit MIDI channel */
  channel: number;
  label: string;
}

export interface ChordsPreset {
  root: number; // 0..11
  scale: ScaleId;
  octave: number; // 1..6
  quality: ChordQuality;
  inversion: number; // 0..2
  strumMs: number; // 0..150
  strumRndMs: number; // 0..60
  velocity: number; // 1..127
  channel: number; // 0..16
}

export interface StringsPreset {
  tuningId: string;
  startFret: number; // 0..12
  channel: number; // 0..16
  velocity: number; // 1..127
}

export interface ArpPreset {
  enabled: boolean;
  noteRepeat: boolean;
  division: GridDivision;
  pattern: ArpPattern;
  octaves: number; // 1..3
  gatePct: number; // 20..95
  gateRndPct: number; // 0..30
  swing: number; // 0..0.6
  velocity: number; // 1..127
  velRnd: number; // 0..50
  timeRndMs: number; // 0..25
  probability: number; // 10..100
  latch: boolean;
  channel: number; // 0..16
}

export interface MpePreset {
  enabled: boolean;
  bendRange: number; // 2..48
}

export type KeysExprMode = 'gliss' | 'mod' | 'pitch';

export interface MidiPreset {
  version: 1;
  name: string;
  globalChannel: number;
  bpm: number;
  pads: {
    baseNote: number;
    velocityMode: VelocityMode;
    fixedVelocity: number;
    channel: number;
  };
  keys: {
    startOctave: number;
    octaves: number;
    velocityMode: VelocityMode;
    fixedVelocity: number;
    channel: number;
    exprMode: KeysExprMode;
    modCc: number;
    pitchBendRange: number;
  };
  xy: {
    xCc: number;
    yCc: number;
    invertX: boolean;
    invertY: boolean;
    hold: boolean;
    gateNote: number;
    channel: number;
  };
  faders: FaderConfig[];
  sensors: SensorsPreset;
  chords: ChordsPreset;
  strings: StringsPreset;
  arp: ArpPreset;
  sequencer: SequencerPreset;
  mpe: MpePreset;
  buttons: HardwareButtonConfig[];
  mod: ModMatrixPreset;
}

export const DEFAULT_CHORDS_PRESET: ChordsPreset = {
  root: 0,
  scale: 'major',
  octave: 3,
  quality: '7th',
  inversion: 0,
  strumMs: 18,
  strumRndMs: 0,
  velocity: 100,
  channel: 0,
};

export const DEFAULT_STRINGS_PRESET: StringsPreset = {
  tuningId: 'guitar',
  startFret: 0,
  channel: 0,
  velocity: 100,
};

export const DEFAULT_ARP_PRESET: ArpPreset = {
  enabled: false,
  noteRepeat: false,
  division: '1/16',
  pattern: 'up',
  octaves: 2,
  gatePct: 55,
  gateRndPct: 0,
  swing: 0,
  velocity: 100,
  velRnd: 0,
  timeRndMs: 0,
  probability: 100,
  latch: false,
  channel: 0,
};

export const DEFAULT_MPE_PRESET: MpePreset = {
  enabled: false,
  bendRange: 48,
};

export const DEFAULT_PRESET: MidiPreset = {
  version: 1,
  name: 'DEFAULT',
  globalChannel: 1,
  bpm: 120,
  pads: {
    baseNote: 36,
    velocityMode: 'pos-y',
    fixedVelocity: 100,
    channel: 10,
  },
  keys: {
    startOctave: 3,
    octaves: 2,
    velocityMode: 'pos-y',
    fixedVelocity: 100,
    channel: 0,
    exprMode: 'gliss',
    modCc: 74,
    pitchBendRange: 2,
  },
  xy: {
    xCc: 74,
    yCc: 1,
    invertX: false,
    invertY: false,
    hold: false,
    gateNote: -1,
    channel: 0,
  },
  faders: [
    { cc: 7, channel: 0, label: 'VOL' },
    { cc: 11, channel: 0, label: 'EXP' },
    { cc: 74, channel: 0, label: 'CUT' },
    { cc: 71, channel: 0, label: 'RES' },
    { cc: 73, channel: 0, label: 'ATK' },
    { cc: 72, channel: 0, label: 'REL' },
    { cc: 91, channel: 0, label: 'REV' },
    { cc: 93, channel: 0, label: 'CHO' },
  ],
  sensors: cloneSensorsPreset(DEFAULT_SENSORS_PRESET),
  chords: { ...DEFAULT_CHORDS_PRESET },
  strings: { ...DEFAULT_STRINGS_PRESET },
  arp: { ...DEFAULT_ARP_PRESET },
  sequencer: createDefaultSequencerPreset(),
  mpe: { ...DEFAULT_MPE_PRESET },
  buttons: createDefaultButtonsPreset(),
  mod: createDefaultModPreset(),
};

export function clonePreset(preset: MidiPreset): MidiPreset {
  return {
    ...preset,
    pads: { ...preset.pads },
    keys: { ...preset.keys },
    xy: { ...preset.xy },
    faders: preset.faders.map((f) => ({ ...f })),
    sensors: cloneSensorsPreset(preset.sensors),
    chords: { ...preset.chords },
    strings: { ...preset.strings },
    arp: { ...preset.arp },
    sequencer: cloneSequencerPreset(preset.sequencer),
    mpe: { ...preset.mpe },
    buttons: cloneButtonsPreset(preset.buttons),
    mod: cloneModPreset(preset.mod),
  };
}

export function serializePreset(preset: MidiPreset): string {
  return JSON.stringify(preset, null, 2);
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isVelocityMode(value: unknown): value is VelocityMode {
  return value === 'pos-y' || value === 'fixed';
}

const VALID_SCALES = new Set<string>([
  'major',
  'minor',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'locrian',
]);
const VALID_QUALITIES = new Set<string>(['triad', '7th', 'maj7', 'sus4', 'add9', 'power']);
const VALID_DIVISIONS = new Set<string>(['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32']);
const VALID_PATTERNS = new Set<string>(['up', 'down', 'up-down', 'random']);

export type ParsePresetResult =
  | { ok: true; preset: MidiPreset }
  | { ok: false; error: string };

export function parsePreset(raw: string): ParsePresetResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Некорректный JSON файл' };
  }

  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: 'Ожидался объект пресета' };
  }

  const obj = data as Record<string, unknown>;

  if (obj.version !== 1) {
    return { ok: false, error: 'Неподдерживаемая версия пресета (ожидается 1)' };
  }

  if (typeof obj.name !== 'string' || obj.name.trim().length === 0 || obj.name.length > 32) {
    return { ok: false, error: 'Поле name должно быть строкой от 1 до 32 символов' };
  }

  if (!isIntInRange(obj.globalChannel, 1, 16)) {
    return { ok: false, error: 'globalChannel должен быть целым числом 1–16' };
  }

  const bpm = isIntInRange(obj.bpm, 40, 240) ? obj.bpm : 120;

  const pads = obj.pads as Record<string, unknown> | undefined;
  if (!pads || typeof pads !== 'object') {
    return { ok: false, error: 'Отсутствует секция pads' };
  }
  if (
    !isIntInRange(pads.baseNote, 0, 127) ||
    !isVelocityMode(pads.velocityMode) ||
    !isIntInRange(pads.fixedVelocity, 1, 127) ||
    !isIntInRange(pads.channel, 0, 16)
  ) {
    return { ok: false, error: 'Неверные параметры в секции pads' };
  }

  const keys = obj.keys as Record<string, unknown> | undefined;
  if (!keys || typeof keys !== 'object') {
    return { ok: false, error: 'Отсутствует секция keys' };
  }
  if (
    !isIntInRange(keys.startOctave, 0, 7) ||
    !isIntInRange(keys.octaves, 1, 3) ||
    !isVelocityMode(keys.velocityMode) ||
    !isIntInRange(keys.fixedVelocity, 1, 127) ||
    !isIntInRange(keys.channel, 0, 16)
  ) {
    return { ok: false, error: 'Неверные параметры в секции keys' };
  }

  const xy = obj.xy as Record<string, unknown> | undefined;
  if (!xy || typeof xy !== 'object') {
    return { ok: false, error: 'Отсутствует секция xy' };
  }
  if (
    !isIntInRange(xy.xCc, 0, 127) ||
    !isIntInRange(xy.yCc, 0, 127) ||
    typeof xy.invertX !== 'boolean' ||
    typeof xy.invertY !== 'boolean' ||
    typeof xy.hold !== 'boolean' ||
    !isIntInRange(xy.gateNote, -1, 127) ||
    !isIntInRange(xy.channel, 0, 16)
  ) {
    return { ok: false, error: 'Неверные параметры в секции xy' };
  }

  if (!Array.isArray(obj.faders) || obj.faders.length !== 8) {
    return { ok: false, error: 'Секция faders должна содержать ровно 8 элементов' };
  }

  const faders: FaderConfig[] = [];
  for (let i = 0; i < obj.faders.length; i++) {
    const f = obj.faders[i] as Record<string, unknown> | undefined;
    if (
      !f ||
      typeof f !== 'object' ||
      !isIntInRange(f.cc, 0, 127) ||
      !isIntInRange(f.channel, 0, 16) ||
      typeof f.label !== 'string' ||
      f.label.length > 8
    ) {
      return { ok: false, error: `Неверный параметр фейдера #${i + 1}` };
    }
    faders.push({
      cc: f.cc,
      channel: f.channel,
      label: f.label.trim().toUpperCase() || `CC${f.cc}`,
    });
  }

  let sensors = cloneSensorsPreset(DEFAULT_SENSORS_PRESET);
  if (obj.sensors !== undefined) {
    const s = obj.sensors as Record<string, unknown> | null;
    if (
      !s ||
      typeof s !== 'object' ||
      !isValidContinuousConfig(s.pitch) ||
      !isValidContinuousConfig(s.roll) ||
      !isValidContinuousConfig(s.yaw) ||
      !isValidContinuousConfig(s.shake) ||
      !isValidHitConfig(s.hit) ||
      !isValidProximityConfig(s.proximity) ||
      !isValidContinuousConfig(s.ambientLight)
    ) {
      return { ok: false, error: 'Неверные параметры в секции sensors' };
    }
    sensors = cloneSensorsPreset({
      pitch: s.pitch,
      roll: s.roll,
      yaw: s.yaw,
      shake: s.shake,
      hit: s.hit,
      proximity: s.proximity,
      ambientLight: s.ambientLight,
    });
  }

  // Optional Stage 3 sections (backwards compatible)
  let chords: ChordsPreset = { ...DEFAULT_CHORDS_PRESET };
  if (obj.chords && typeof obj.chords === 'object') {
    const c = obj.chords as Record<string, unknown>;
    if (
      isIntInRange(c.root, 0, 11) &&
      typeof c.scale === 'string' && VALID_SCALES.has(c.scale) &&
      isIntInRange(c.octave, 1, 6) &&
      typeof c.quality === 'string' && VALID_QUALITIES.has(c.quality) &&
      isIntInRange(c.inversion, 0, 2) &&
      isIntInRange(c.strumMs, 0, 150) &&
      isIntInRange(c.velocity, 1, 127) &&
      isIntInRange(c.channel, 0, 16)
    ) {
      chords = {
        root: c.root,
        scale: c.scale as ScaleId,
        octave: c.octave,
        quality: c.quality as ChordQuality,
        inversion: c.inversion,
        strumMs: c.strumMs,
        strumRndMs: isIntInRange(c.strumRndMs, 0, 60) ? c.strumRndMs : 0,
        velocity: c.velocity,
        channel: c.channel,
      };
    }
  }

  let strings: StringsPreset = { ...DEFAULT_STRINGS_PRESET };
  if (obj.strings && typeof obj.strings === 'object') {
    const st = obj.strings as Record<string, unknown>;
    if (
      typeof st.tuningId === 'string' &&
      isIntInRange(st.startFret, 0, 12) &&
      isIntInRange(st.channel, 0, 16) &&
      isIntInRange(st.velocity, 1, 127)
    ) {
      strings = {
        tuningId: st.tuningId,
        startFret: st.startFret,
        channel: st.channel,
        velocity: st.velocity,
      };
    }
  }

  let arp: ArpPreset = { ...DEFAULT_ARP_PRESET };
  if (obj.arp && typeof obj.arp === 'object') {
    const a = obj.arp as Record<string, unknown>;
    if (
      typeof a.enabled === 'boolean' &&
      typeof a.noteRepeat === 'boolean' &&
      typeof a.division === 'string' && VALID_DIVISIONS.has(a.division) &&
      typeof a.pattern === 'string' && VALID_PATTERNS.has(a.pattern) &&
      isIntInRange(a.octaves, 1, 3) &&
      isIntInRange(a.gatePct, 20, 95) &&
      typeof a.latch === 'boolean' &&
      isIntInRange(a.channel, 0, 16)
    ) {
      arp = {
        enabled: a.enabled,
        noteRepeat: a.noteRepeat,
        division: a.division as GridDivision,
        pattern: a.pattern as ArpPattern,
        octaves: a.octaves,
        gatePct: a.gatePct,
        gateRndPct: isIntInRange(a.gateRndPct, 0, 30) ? a.gateRndPct : 0,
        swing: typeof a.swing === 'number' && a.swing >= 0 && a.swing <= 0.6 ? a.swing : 0,
        velocity: isIntInRange(a.velocity, 1, 127) ? a.velocity : 100,
        velRnd: isIntInRange(a.velRnd, 0, 50) ? a.velRnd : 0,
        timeRndMs: isIntInRange(a.timeRndMs, 0, 25) ? a.timeRndMs : 0,
        probability: isIntInRange(a.probability, 10, 100) ? a.probability : 100,
        latch: a.latch,
        channel: a.channel,
      };
    }
  }

  let sequencer: SequencerPreset = createDefaultSequencerPreset();
  if (obj.sequencer && typeof obj.sequencer === 'object') {
    const sq = obj.sequencer as Record<string, unknown>;
    if (
      (sq.length === 8 || sq.length === 16) &&
      typeof sq.swing === 'number' && sq.swing >= 0 && sq.swing <= 0.6 &&
      Array.isArray(sq.tracks) && sq.tracks.length === 8
    ) {
      const okTracks = sq.tracks.every((t) => {
        if (!t || typeof t !== 'object') return false;
        const tr = t as Record<string, unknown>;
        return (
          typeof tr.label === 'string' &&
          isIntInRange(tr.note, 0, 127) &&
          isIntInRange(tr.channel, 0, 16) &&
          isIntInRange(tr.velocity, 1, 127) &&
          typeof tr.muted === 'boolean' &&
          Array.isArray(tr.steps) &&
          tr.steps.length === 16 &&
          tr.steps.every((st) => typeof st === 'boolean')
        );
      });
      if (okTracks) {
        const cloned = cloneSequencerPreset(sq as unknown as SequencerPreset);
        sequencer = {
          ...cloned,
          timeRndMs: isIntInRange(sq.timeRndMs, 0, 25) ? sq.timeRndMs : 0,
          velRnd: isIntInRange(sq.velRnd, 0, 50) ? sq.velRnd : 0,
          probability: isIntInRange(sq.probability, 10, 100) ? sq.probability : 100,
        };
      }
    }
  }

  let mpe: MpePreset = { ...DEFAULT_MPE_PRESET };
  if (obj.mpe && typeof obj.mpe === 'object') {
    const m = obj.mpe as Record<string, unknown>;
    if (typeof m.enabled === 'boolean' && isIntInRange(m.bendRange, 2, 48)) {
      mpe = { enabled: m.enabled, bendRange: m.bendRange };
    }
  }

  let buttons: HardwareButtonConfig[] = createDefaultButtonsPreset();
  if (Array.isArray(obj.buttons) && obj.buttons.length === BUTTON_COUNT) {
    if (obj.buttons.every(isValidButtonConfig)) {
      buttons = cloneButtonsPreset(obj.buttons);
    }
  }

  let mod: ModMatrixPreset = createDefaultModPreset();
  if (isValidModPreset(obj.mod)) {
    mod = cloneModPreset(obj.mod);
  }

  const exprMode: KeysExprMode =
    keys.exprMode === 'mod' || keys.exprMode === 'pitch' || keys.exprMode === 'gliss'
      ? keys.exprMode
      : 'gliss';

  return {
    ok: true,
    preset: {
      version: 1,
      name: obj.name.trim(),
      globalChannel: obj.globalChannel,
      bpm,
      pads: {
        baseNote: pads.baseNote,
        velocityMode: pads.velocityMode,
        fixedVelocity: pads.fixedVelocity,
        channel: pads.channel,
      },
      keys: {
        startOctave: keys.startOctave,
        octaves: keys.octaves,
        velocityMode: keys.velocityMode,
        fixedVelocity: keys.fixedVelocity,
        channel: keys.channel,
        exprMode,
        modCc: isIntInRange(keys.modCc, 0, 127) ? keys.modCc : 74,
        pitchBendRange: isIntInRange(keys.pitchBendRange, 1, 24) ? keys.pitchBendRange : 2,
      },
      xy: {
        xCc: xy.xCc,
        yCc: xy.yCc,
        invertX: xy.invertX,
        invertY: xy.invertY,
        hold: xy.hold,
        gateNote: xy.gateNote,
        channel: xy.channel,
      },
      faders,
      sensors,
      chords,
      strings,
      arp,
      sequencer,
      mpe,
      buttons,
      mod,
    },
  };
}
