import { buildNoteOff, buildNoteOn, clamp7, clampChannel, type MidiBytes } from './protocol';

export interface ActiveNote {
  channel: number;
  note: number;
}

function noteKey(channel: number, note: number): string {
  return `${clampChannel(channel)}:${clamp7(note)}`;
}

function parseNoteKey(key: string): ActiveNote {
  const [ch, n] = key.split(':').map(Number);
  return { channel: ch, note: n };
}

/**
 * Reference-counted multitouch MIDI note tracker.
 * Prevents stuck notes during glissando, overlapping fingers on the same note,
 * tab switches, blur/visibility changes, and cable disconnects.
 */
export class NoteTracker {
  private readonly pointers = new Map<number, ActiveNote>();
  private readonly refCounts = new Map<string, number>();

  press(pointerId: number, channel: number, note: number, velocity: number): MidiBytes[] {
    const ch = clampChannel(channel);
    const n = clamp7(note);
    const vel = Math.max(1, clamp7(velocity));
    const events: MidiBytes[] = [];

    const prev = this.pointers.get(pointerId);
    if (prev) {
      if (prev.channel === ch && prev.note === n) {
        return events;
      }
      events.push(...this.decrementRef(prev.channel, prev.note));
    }

    this.pointers.set(pointerId, { channel: ch, note: n });
    events.push(...this.incrementRef(ch, n, vel));
    return events;
  }

  move(pointerId: number, channel: number, note: number | null, velocity: number): MidiBytes[] {
    if (note === null) {
      return this.release(pointerId);
    }
    const ch = clampChannel(channel);
    const n = clamp7(note);
    const prev = this.pointers.get(pointerId);
    if (prev && prev.channel === ch && prev.note === n) {
      return [];
    }
    return this.press(pointerId, ch, n, velocity);
  }

  release(pointerId: number): MidiBytes[] {
    const prev = this.pointers.get(pointerId);
    if (!prev) {
      return [];
    }
    this.pointers.delete(pointerId);
    return this.decrementRef(prev.channel, prev.note);
  }

  releaseAll(): MidiBytes[] {
    const events: MidiBytes[] = [];
    for (const key of this.refCounts.keys()) {
      const { channel, note } = parseNoteKey(key);
      events.push(buildNoteOff(channel, note));
    }
    this.pointers.clear();
    this.refCounts.clear();
    return events;
  }

  getPointerNote(pointerId: number): ActiveNote | null {
    return this.pointers.get(pointerId) ?? null;
  }

  getActiveNotes(): ActiveNote[] {
    return Array.from(this.refCounts.keys(), parseNoteKey);
  }

  getActiveNoteSet(): Set<number> {
    const set = new Set<number>();
    for (const key of this.refCounts.keys()) {
      set.add(parseNoteKey(key).note);
    }
    return set;
  }

  getActiveCount(): number {
    return this.refCounts.size;
  }

  getPointerCount(): number {
    return this.pointers.size;
  }

  isNoteActive(channel: number, note: number): boolean {
    return (this.refCounts.get(noteKey(channel, note)) ?? 0) > 0;
  }

  private incrementRef(channel: number, note: number, velocity: number): MidiBytes[] {
    const key = noteKey(channel, note);
    const current = this.refCounts.get(key) ?? 0;
    this.refCounts.set(key, current + 1);
    if (current === 0) {
      return [buildNoteOn(channel, note, velocity)];
    }
    return [];
  }

  private decrementRef(channel: number, note: number): MidiBytes[] {
    const key = noteKey(channel, note);
    const current = this.refCounts.get(key) ?? 0;
    if (current <= 1) {
      this.refCounts.delete(key);
      if (current === 1) {
        return [buildNoteOff(channel, note)];
      }
      return [];
    }
    this.refCounts.set(key, current - 1);
    return [];
  }
}
