import { clamp7, type MidiBytes } from './protocol';

/** Standard Mackie Control Universal (MCU) note numbers on MIDI Channel 1 */
export const MCU_NOTES = {
  // Per-strip offsets (add strip index 0..7)
  REC_ARM_BASE: 0,
  SOLO_BASE: 8,
  MUTE_BASE: 16,
  SELECT_BASE: 24,
  FADER_TOUCH_BASE: 104,

  // Banking
  BANK_LEFT: 46,
  BANK_RIGHT: 47,
  CH_LEFT: 48,
  CH_RIGHT: 49,

  // Transport
  CYCLE: 86,
  REW: 91,
  FF: 92,
  STOP: 93,
  PLAY: 94,
  REC: 95,
} as const;

export interface McuStripState {
  label: string;
  /** 14-bit fader value 0..16383 */
  fader: number;
  mute: boolean;
  solo: boolean;
  recArm: boolean;
  select: boolean;
  touched: boolean;
}

export interface McuState {
  strips: McuStripState[];
  transport: {
    rew: boolean;
    ff: boolean;
    stop: boolean;
    play: boolean;
    rec: boolean;
    cycle: boolean;
  };
  /** Visual bank offset tracked locally for user reference */
  bankOffset: number;
}

export function createInitialMcuState(): McuState {
  return {
    strips: Array.from({ length: 8 }, (_, i) => ({
      label: `TRK ${i + 1}`,
      fader: 12000,
      mute: false,
      solo: false,
      recArm: false,
      select: i === 0,
      touched: false,
    })),
    transport: {
      rew: false,
      ff: false,
      stop: true,
      play: false,
      rec: false,
      cycle: false,
    },
    bankOffset: 0,
  };
}

export function buildMcuNote(note: number, pressed: boolean): MidiBytes {
  return [pressed ? 0x90 : 0x80, clamp7(note), pressed ? 127 : 0];
}

export function buildMcuFader(stripIndex: number, value14: number): MidiBytes {
  const ch = Math.max(0, Math.min(7, Math.round(stripIndex)));
  const v = Math.max(0, Math.min(16383, Math.round(value14)));
  const lsb = v & 0x7F;
  const msb = (v >> 7) & 0x7F;
  return [0xE0 | ch, lsb, msb];
}

export function parsePitchBend14(lsb: number, msb: number): number {
  return ((msb & 0x7F) << 7) | (lsb & 0x7F);
}

/**
 * Applies incoming MIDI feedback bytes (from Fender Studio Pro MCU output)
 * to McuState. Returns a new McuState object if anything changed, or null.
 */
export function applyMcuFeedback(
  state: McuState,
  bytes: Uint8Array | number[]
): McuState | null {
  if (bytes.length < 3) return null;
  const status = bytes[0] & 0xF0;
  const ch = bytes[0] & 0x0F;
  const d1 = bytes[1];
  const d2 = bytes[2];

  // Fader feedback: Pitch Bend on channels 1..8 (0..7)
  if (status === 0xE0 && ch >= 0 && ch < 8) {
    const strip = state.strips[ch];
    if (strip.touched) return null; // Never fight the user's finger
    const val14 = parsePitchBend14(d1, d2);
    if (strip.fader === val14) return null;
    const nextStrips = state.strips.slice();
    nextStrips[ch] = { ...strip, fader: val14 };
    return { ...state, strips: nextStrips };
  }

  // LED feedback: Note On (velocity >= 64 = ON, 0 or Note Off = OFF) on CH 1
  if (ch === 0 && (status === 0x90 || status === 0x80)) {
    const isOn = status === 0x90 && d2 > 0;

    if (d1 >= MCU_NOTES.REC_ARM_BASE && d1 < MCU_NOTES.REC_ARM_BASE + 8) {
      const idx = d1 - MCU_NOTES.REC_ARM_BASE;
      if (state.strips[idx].recArm === isOn) return null;
      const next = state.strips.slice();
      next[idx] = { ...next[idx], recArm: isOn };
      return { ...state, strips: next };
    }
    if (d1 >= MCU_NOTES.SOLO_BASE && d1 < MCU_NOTES.SOLO_BASE + 8) {
      const idx = d1 - MCU_NOTES.SOLO_BASE;
      if (state.strips[idx].solo === isOn) return null;
      const next = state.strips.slice();
      next[idx] = { ...next[idx], solo: isOn };
      return { ...state, strips: next };
    }
    if (d1 >= MCU_NOTES.MUTE_BASE && d1 < MCU_NOTES.MUTE_BASE + 8) {
      const idx = d1 - MCU_NOTES.MUTE_BASE;
      if (state.strips[idx].mute === isOn) return null;
      const next = state.strips.slice();
      next[idx] = { ...next[idx], mute: isOn };
      return { ...state, strips: next };
    }
    if (d1 >= MCU_NOTES.SELECT_BASE && d1 < MCU_NOTES.SELECT_BASE + 8) {
      const idx = d1 - MCU_NOTES.SELECT_BASE;
      if (state.strips[idx].select === isOn) return null;
      const next = state.strips.slice();
      next[idx] = { ...next[idx], select: isOn };
      return { ...state, strips: next };
    }

    const t = state.transport;
    if (d1 === MCU_NOTES.PLAY && t.play !== isOn) {
      return { ...state, transport: { ...t, play: isOn } };
    }
    if (d1 === MCU_NOTES.STOP && t.stop !== isOn) {
      return { ...state, transport: { ...t, stop: isOn } };
    }
    if (d1 === MCU_NOTES.REC && t.rec !== isOn) {
      return { ...state, transport: { ...t, rec: isOn } };
    }
    if (d1 === MCU_NOTES.CYCLE && t.cycle !== isOn) {
      return { ...state, transport: { ...t, cycle: isOn } };
    }
    if (d1 === MCU_NOTES.REW && t.rew !== isOn) {
      return { ...state, transport: { ...t, rew: isOn } };
    }
    if (d1 === MCU_NOTES.FF && t.ff !== isOn) {
      return { ...state, transport: { ...t, ff: isOn } };
    }
  }

  return null;
}

/** Formats MCU fader 0..16383 as approximate percentage 0..100 */
export function mcuFaderPercent(value14: number): number {
  return Math.max(0, Math.min(100, Math.round((value14 / 16383) * 100)));
}
