import { clamp7, noteName } from './protocol';

export interface KeyRect {
  note: number;
  name: string;
  isBlack: boolean;
  /** Normalized left edge in [0, 1] */
  x: number;
  /** Normalized width in [0, 1] */
  width: number;
  /** Normalized height in [0, 1] */
  height: number;
}

export interface KeyboardLayout {
  whiteKeys: KeyRect[];
  blackKeys: KeyRect[];
  totalWhite: number;
  minNote: number;
  maxNote: number;
}

export const BLACK_KEY_HEIGHT_RATIO = 0.6;
export const BLACK_KEY_WIDTH_RATIO = 0.62;

const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11] as const;
const BLACK_OFFSETS: { semitone: number; afterWhiteIndex: number }[] = [
  { semitone: 1, afterWhiteIndex: 0 },
  { semitone: 3, afterWhiteIndex: 1 },
  { semitone: 6, afterWhiteIndex: 3 },
  { semitone: 8, afterWhiteIndex: 4 },
  { semitone: 10, afterWhiteIndex: 5 },
];

export function buildKeyboardLayout(startOctave: number, octaves: number): KeyboardLayout {
  const safeOctaves = Math.max(1, Math.min(3, Math.round(octaves)));
  const safeStartOctave = Math.max(0, Math.min(7, Math.round(startOctave)));
  const minNote = clamp7((safeStartOctave + 1) * 12);

  // Include final C of top octave for natural playable span
  const totalWhite = safeOctaves * 7 + 1;
  const whiteWidth = 1 / totalWhite;
  const blackWidth = whiteWidth * BLACK_KEY_WIDTH_RATIO;

  const whiteKeys: KeyRect[] = [];
  const blackKeys: KeyRect[] = [];

  for (let oct = 0; oct < safeOctaves; oct++) {
    const octBase = minNote + oct * 12;
    const whiteBaseIndex = oct * 7;

    for (let i = 0; i < WHITE_SEMITONES.length; i++) {
      const note = octBase + WHITE_SEMITONES[i];
      if (note > 127) continue;
      whiteKeys.push({
        note,
        name: noteName(note),
        isBlack: false,
        x: (whiteBaseIndex + i) * whiteWidth,
        width: whiteWidth,
        height: 1,
      });
    }

    for (const entry of BLACK_OFFSETS) {
      const note = octBase + entry.semitone;
      if (note > 127) continue;
      const boundary = (whiteBaseIndex + entry.afterWhiteIndex + 1) * whiteWidth;
      blackKeys.push({
        note,
        name: noteName(note),
        isBlack: true,
        x: boundary - blackWidth / 2,
        width: blackWidth,
        height: BLACK_KEY_HEIGHT_RATIO,
      });
    }
  }

  const finalNote = minNote + safeOctaves * 12;
  if (finalNote <= 127) {
    whiteKeys.push({
      note: finalNote,
      name: noteName(finalNote),
      isBlack: false,
      x: safeOctaves * 7 * whiteWidth,
      width: whiteWidth,
      height: 1,
    });
  }

  const maxNote = whiteKeys.length > 0 ? whiteKeys[whiteKeys.length - 1].note : minNote;

  return {
    whiteKeys,
    blackKeys,
    totalWhite,
    minNote,
    maxNote,
  };
}

/**
 * Pure coordinate hit-test for both single press and glissando.
 * Returns null if the pointer leaves the keyboard rectangle.
 */
export function hitTestKeyboard(
  layout: KeyboardLayout,
  normX: number,
  normY: number
): number | null {
  if (!Number.isFinite(normX) || !Number.isFinite(normY)) return null;
  if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;

  if (normY <= BLACK_KEY_HEIGHT_RATIO) {
    for (const key of layout.blackKeys) {
      if (normX >= key.x && normX <= key.x + key.width) {
        return key.note;
      }
    }
  }

  for (let i = 0; i < layout.whiteKeys.length; i++) {
    const key = layout.whiteKeys[i];
    const isLast = i === layout.whiteKeys.length - 1;
    if (normX >= key.x && (isLast ? normX <= key.x + key.width + 1e-9 : normX < key.x + key.width)) {
      return key.note;
    }
  }

  return null;
}

/**
 * MPC-style 4x4 pad mapping: bottom-left is baseNote (index 0), top-right is baseNote + 15.
 */
export function computePadNote(baseNote: number, rowFromTop: number, col: number): number {
  const rowFromBottom = 3 - rowFromTop;
  return clamp7(baseNote + rowFromBottom * 4 + col);
}
