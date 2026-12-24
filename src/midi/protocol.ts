export type MidiBytes = [number, number] | [number, number, number];

export type VelocityMode = 'pos-y' | 'fixed';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function clamp7(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(127, Math.round(value)));
}

export function clampChannel(channel: number): number {
  if (!Number.isFinite(channel)) return 1;
  return Math.max(1, Math.min(16, Math.round(channel)));
}

export function resolveChannel(scopedChannel: number, globalChannel: number): number {
  return scopedChannel >= 1 && scopedChannel <= 16
    ? Math.round(scopedChannel)
    : clampChannel(globalChannel);
}

export function noteName(note: number): string {
  const n = clamp7(note);
  const name = NOTE_NAMES[n % 12];
  const octave = Math.floor(n / 12) - 1;
  return `${name}${octave}`;
}

export function buildNoteOn(channel: number, note: number, velocity: number): MidiBytes {
  const ch = clampChannel(channel) - 1;
  return [0x90 | ch, clamp7(note), clamp7(velocity)];
}

export function buildNoteOff(channel: number, note: number): MidiBytes {
  const ch = clampChannel(channel) - 1;
  return [0x80 | ch, clamp7(note), 0];
}

export function buildCC(channel: number, cc: number, value: number): MidiBytes {
  const ch = clampChannel(channel) - 1;
  return [0xB0 | ch, clamp7(cc), clamp7(value)];
}

export function buildProgramChange(channel: number, program: number): MidiBytes {
  const ch = clampChannel(channel) - 1;
  return [0xC0 | ch, clamp7(program)];
}

export function buildPanicMessages(): MidiBytes[] {
  const messages: MidiBytes[] = [];
  for (let ch = 1; ch <= 16; ch++) {
    // Sustain off, All Notes Off, All Sound Off
    messages.push(buildCC(ch, 64, 0));
    messages.push(buildCC(ch, 123, 0));
    messages.push(buildCC(ch, 120, 0));
  }
  return messages;
}

export function computeVelocityFromY(
  normY: number,
  mode: VelocityMode,
  fixedVelocity: number
): number {
  if (mode === 'fixed') {
    return Math.max(1, clamp7(fixedVelocity));
  }
  const clampedY = Math.max(0, Math.min(1, Number.isFinite(normY) ? normY : 0.5));
  // Bottom of pad/key (y=1) is loudest (127); top (y=0) is soft (24)
  return Math.max(1, clamp7(24 + clampedY * (127 - 24)));
}

export function formatMidiMessage(bytes: MidiBytes): string {
  const status = bytes[0] & 0xF0;
  const ch = (bytes[0] & 0x0F) + 1;
  const d1 = bytes[1];
  const d2 = bytes[2] ?? 0;
  if (status === 0x90 && d2 > 0) {
    return `CH${ch} ON ${noteName(d1)}(${d1}) V${d2}`;
  }
  if (status === 0x80 || (status === 0x90 && d2 === 0)) {
    return `CH${ch} OFF ${noteName(d1)}(${d1})`;
  }
  if (status === 0xB0) {
    return `CH${ch} CC${d1} ${d2}`;
  }
  if (status === 0xE0) {
    const val14 = ((d2 & 0x7F) << 7) | (d1 & 0x7F);
    return `CH${ch} PB ${val14}`;
  }
  if (status === 0xD0) {
    return `CH${ch} AT ${d1}`;
  }
  if (status === 0xC0) {
    return `CH${ch} PC ${d1}`;
  }
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}
