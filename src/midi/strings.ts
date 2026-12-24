import { clamp7 } from './protocol';

export interface TuningDef {
  id: string;
  label: string;
  /** Open string MIDI notes ordered from top row (high pitch) to bottom row (low pitch) */
  openNotes: number[];
}

export const STRING_TUNINGS: TuningDef[] = [
  { id: 'guitar', label: 'GUITAR', openNotes: [64, 59, 55, 50, 45, 40] },
  { id: 'dropd', label: 'DROP D', openNotes: [64, 59, 55, 50, 45, 38] },
  { id: 'openg', label: 'OPEN G', openNotes: [62, 59, 55, 50, 43, 38] },
  { id: 'dadgad', label: 'DADGAD', openNotes: [62, 57, 55, 50, 45, 38] },
  { id: 'ukulele', label: 'UKULELE', openNotes: [69, 64, 60, 67] },
  { id: 'bass', label: 'BASS', openNotes: [43, 38, 33, 28] },
];

export function getTuning(id: string): TuningDef {
  return STRING_TUNINGS.find((t) => t.id === id) ?? STRING_TUNINGS[0];
}

export function stringFretNote(openNote: number, fret: number): number {
  return clamp7(openNote + Math.max(0, Math.round(fret)));
}
