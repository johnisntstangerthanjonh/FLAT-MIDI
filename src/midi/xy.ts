import { clamp7, buildCC, type MidiBytes } from './protocol';

export type XyAxisMode = 'xy' | 'x' | 'y';

export interface XyCoords {
  x: number;
  y: number;
}

export interface XyUpdateInput {
  mode: XyAxisMode;
  prev: XyCoords;
  nextRaw: XyCoords;
  channel: number;
  xCc: number;
  yCc: number;
  /** Optional last sent values to suppress duplicate CC messages */
  lastSent: { x: number | null; y: number | null };
}

export interface XyUpdateResult {
  next: XyCoords;
  messages: MidiBytes[];
  lastSent: { x: number | null; y: number | null };
}

/**
 * Pure XY axis-lock and change-only CC emitter.
 * In 'x' mode only xCc can change/send; in 'y' mode only yCc can change/send.
 * This lets DAW MIDI Learn / Recently Touched bind one axis at a time cleanly.
 */
export function computeXyUpdate(input: XyUpdateInput): XyUpdateResult {
  const sendX = input.mode === 'xy' || input.mode === 'x';
  const sendY = input.mode === 'xy' || input.mode === 'y';

  const nextX = sendX ? clamp7(input.nextRaw.x) : input.prev.x;
  const nextY = sendY ? clamp7(input.nextRaw.y) : input.prev.y;

  const messages: MidiBytes[] = [];
  let sentX = input.lastSent.x;
  let sentY = input.lastSent.y;

  if (sendX && nextX !== sentX) {
    messages.push(buildCC(input.channel, input.xCc, nextX));
    sentX = nextX;
  }

  if (sendY && nextY !== sentY) {
    messages.push(buildCC(input.channel, input.yCc, nextY));
    sentY = nextY;
  }

  return {
    next: { x: nextX, y: nextY },
    messages,
    lastSent: { x: sentX, y: sentY },
  };
}
