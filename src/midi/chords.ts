import { clamp7, noteName } from './protocol';

export type ScaleId =
  | 'major'
  | 'minor'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian';

export type ChordQuality = 'triad' | '7th' | 'maj7' | 'sus4' | 'add9' | 'power';

export const NOTE_LABELS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_INTERVALS: Record<ScaleId, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};

export const SCALE_LABELS: Record<ScaleId, string> = {
  major: 'MAJOR',
  minor: 'MINOR',
  dorian: 'DORIAN',
  phrygian: 'PHRYG',
  lydian: 'LYDIAN',
  mixolydian: 'MIXO',
  locrian: 'LOCR',
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'I+'] as const;

export interface ChordPadDef {
  index: number;
  roman: string;
  symbol: string;
  notes: number[];
  noteLabels: string[];
}

function degreeNote(rootPitch: number, scale: number[], baseOctave: number, degreeIdx: number): number {
  const octaveOffset = Math.floor(degreeIdx / 7);
  const wrapped = ((degreeIdx % 7) + 7) % 7;
  const midi = (baseOctave + 1 + octaveOffset) * 12 + rootPitch + scale[wrapped];
  return clamp7(midi);
}

function triadQualitySuffix(intervals: number[]): string {
  const third = intervals[1] - intervals[0];
  const fifth = intervals[2] - intervals[0];
  if (third === 3 && fifth === 6) return 'dim';
  if (third === 3 && fifth === 7) return 'm';
  if (third === 4 && fifth === 8) return 'aug';
  return '';
}

export function buildChordPads(
  rootPitch: number,
  scaleId: ScaleId,
  octave: number,
  quality: ChordQuality,
  inversion: number
): ChordPadDef[] {
  const safeRoot = ((rootPitch % 12) + 12) % 12;
  const scale = SCALE_INTERVALS[scaleId];
  const pads: ChordPadDef[] = [];

  for (let i = 0; i < 8; i++) {
    const rootNote = degreeNote(safeRoot, scale, octave, i);
    let notes: number[];
    let suffix = '';

    if (quality === 'power') {
      notes = [rootNote, clamp7(rootNote + 7), clamp7(rootNote + 12)];
      suffix = '5';
    } else if (quality === 'sus4') {
      notes = [rootNote, clamp7(rootNote + 5), clamp7(rootNote + 7)];
      suffix = 'sus4';
    } else if (quality === 'maj7') {
      const third = degreeNote(safeRoot, scale, octave, i + 2);
      const fifth = degreeNote(safeRoot, scale, octave, i + 4);
      notes = [rootNote, third, fifth, clamp7(rootNote + 11)];
      suffix = third - rootNote === 3 ? 'm(maj7)' : 'maj7';
    } else if (quality === 'add9') {
      const third = degreeNote(safeRoot, scale, octave, i + 2);
      const fifth = degreeNote(safeRoot, scale, octave, i + 4);
      const ninth = clamp7(rootNote + 14);
      notes = [rootNote, third, fifth, ninth];
      suffix = `${triadQualitySuffix([rootNote, third, fifth])}add9`;
    } else if (quality === '7th') {
      const third = degreeNote(safeRoot, scale, octave, i + 2);
      const fifth = degreeNote(safeRoot, scale, octave, i + 4);
      const seventh = degreeNote(safeRoot, scale, octave, i + 6);
      notes = [rootNote, third, fifth, seventh];
      const base = triadQualitySuffix([rootNote, third, fifth]);
      const sevInterval = seventh - rootNote;
      suffix = base === 'm'
        ? sevInterval === 10 ? 'm7' : 'm(maj7)'
        : base === 'dim'
          ? sevInterval === 10 ? 'm7b5' : 'dim7'
          : sevInterval === 11 ? 'maj7' : '7';
    } else {
      const third = degreeNote(safeRoot, scale, octave, i + 2);
      const fifth = degreeNote(safeRoot, scale, octave, i + 4);
      notes = [rootNote, third, fifth];
      suffix = triadQualitySuffix(notes);
    }

    // Apply inversion by raising lowest note(s) an octave
    const safeInv = Math.max(0, Math.min(2, Math.round(inversion)));
    const inverted = notes.slice();
    for (let k = 0; k < safeInv && k < inverted.length; k++) {
      inverted[k] = clamp7(inverted[k] + 12);
    }
    inverted.sort((a, b) => a - b);

    const unique = Array.from(new Set(inverted));
    const rootName = NOTE_LABELS[rootNote % 12];
    const baseRoman = ROMAN[i];
    const roman = suffix.startsWith('m') && !suffix.startsWith('maj')
      ? baseRoman.toLowerCase()
      : suffix === 'dim'
        ? `${baseRoman.toLowerCase()}°`
        : baseRoman;

    pads.push({
      index: i,
      roman,
      symbol: `${rootName}${suffix}`,
      notes: unique,
      noteLabels: unique.map(noteName),
    });
  }

  return pads;
}

/**
 * Computes delay in ms for noteIndex inside a chord strum, with optional random jitter.
 * First note (index 0) always fires immediately at 0ms for tight rhythmic feel.
 */
export function computeStrumDelayMs(
  noteIndex: number,
  baseMs: number,
  randomMs: number,
  rand: () => number = Math.random
): number {
  if (noteIndex <= 0) return 0;
  const safeBase = Math.max(0, Math.min(150, Number.isFinite(baseMs) ? baseMs : 0));
  const safeRnd = Math.max(0, Math.min(60, Number.isFinite(randomMs) ? randomMs : 0));
  const jitter = safeRnd > 0 ? Math.round((rand() * 2 - 1) * safeRnd) : 0;
  return Math.max(0, Math.round(noteIndex * safeBase + jitter));
}
