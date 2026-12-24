import { clamp7, type MidiBytes } from './protocol';

/**
 * Lower Zone MPE allocator:
 * Master channel = 1, member channels = 2..15 (14 simultaneous expressive voices).
 */
export class MpeAllocator {
  private readonly memberChannels = Array.from({ length: 14 }, (_, i) => i + 2); // 2..15
  private readonly pointerToChannel = new Map<number, number>();
  private readonly channelToPointer = new Map<number, number>();
  private rrIndex = 0;

  allocate(pointerId: number): number {
    const existing = this.pointerToChannel.get(pointerId);
    if (existing !== undefined) return existing;

    // First look for a free member channel
    for (let i = 0; i < this.memberChannels.length; i++) {
      const idx = (this.rrIndex + i) % this.memberChannels.length;
      const ch = this.memberChannels[idx];
      if (!this.channelToPointer.has(ch)) {
        this.rrIndex = (idx + 1) % this.memberChannels.length;
        this.pointerToChannel.set(pointerId, ch);
        this.channelToPointer.set(ch, pointerId);
        return ch;
      }
    }

    // Fallback: steal oldest round-robin slot
    const stolen = this.memberChannels[this.rrIndex];
    this.rrIndex = (this.rrIndex + 1) % this.memberChannels.length;
    const prevPtr = this.channelToPointer.get(stolen);
    if (prevPtr !== undefined) {
      this.pointerToChannel.delete(prevPtr);
    }
    this.pointerToChannel.set(pointerId, stolen);
    this.channelToPointer.set(stolen, pointerId);
    return stolen;
  }

  getChannel(pointerId: number): number | null {
    return this.pointerToChannel.get(pointerId) ?? null;
  }

  release(pointerId: number): number | null {
    const ch = this.pointerToChannel.get(pointerId);
    if (ch === undefined) return null;
    this.pointerToChannel.delete(pointerId);
    this.channelToPointer.delete(ch);
    return ch;
  }

  clear(): void {
    this.pointerToChannel.clear();
    this.channelToPointer.clear();
  }
}

export function buildPitchBendSemitones(
  channel: number,
  semitoneOffset: number,
  bendRange: number
): MidiBytes {
  const safeRange = Math.max(1, bendRange);
  const norm = Math.max(-1, Math.min(1, semitoneOffset / safeRange));
  const val = Math.max(0, Math.min(16383, Math.round(8192 + norm * 8191)));
  return [0xE0 | ((channel - 1) & 0x0F), val & 0x7F, (val >> 7) & 0x7F];
}

export function buildChannelPressure(channel: number, pressure: number): MidiBytes {
  // MIDI Channel Pressure (0xDn) MUST be exactly 2 bytes per Web MIDI spec
  return [0xD0 | ((channel - 1) & 0x0F), clamp7(pressure)];
}

/** Standard MPE Pitch Bend Sensitivity RPN (0,0) sent on master/member channel */
export function buildPitchBendRangeRpn(channel: number, semitones: number): MidiBytes[] {
  const ch = (channel - 1) & 0x0F;
  const semi = clamp7(semitones);
  return [
    [0xB0 | ch, 101, 0],
    [0xB0 | ch, 100, 0],
    [0xB0 | ch, 6, semi],
    [0xB0 | ch, 38, 0],
    [0xB0 | ch, 101, 127],
    [0xB0 | ch, 100, 127],
  ];
}

/** Standard MPE Lower Zone Configuration RPN (0,6) sent on master channel 1 */
export function buildMpeZoneRpn(memberChannels: number = 14): MidiBytes[] {
  const count = Math.max(0, Math.min(15, Math.round(memberChannels)));
  return [
    [0xB0, 101, 0],
    [0xB0, 100, 6],
    [0xB0, 6, count],
    [0xB0, 101, 127],
    [0xB0, 100, 127],
  ];
}
