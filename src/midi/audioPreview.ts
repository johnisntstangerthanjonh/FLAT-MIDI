import type { MidiBytes } from './protocol';

interface Voice {
  osc: OscillatorNode;
  gain: GainNode;
}

/**
 * Minimal polyphonic Web Audio monitor (disabled by default in SET).
 * Allows verifying notes, glissando, velocity, and cutoff CC without an attached DAW.
 */
export class AudioPreviewSynth {
  private ctx: AudioContext | null = null;
  private filter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private voices = new Map<string, Voice>();
  private enabled = false;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.allNotesOff();
      return;
    }
    this.ensureContext();
  }

  handleMidi(bytes: MidiBytes): void {
    if (!this.enabled) return;
    const status = bytes[0] & 0xF0;
    const ch = bytes[0] & 0x0F;
    const d1 = bytes[1];
    const d2 = bytes[2] ?? 0;

    if (status === 0x90 && d2 > 0) {
      this.noteOn(ch, d1, d2);
    } else if (status === 0x80 || (status === 0x90 && d2 === 0)) {
      this.noteOff(ch, d1);
    } else if (status === 0xB0) {
      if (d1 === 123 || d1 === 120) {
        this.allNotesOff();
      } else if (d1 === 74 && this.filter && this.ctx) {
        const freq = 120 * Math.pow(80, d2 / 127);
        this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.015);
      } else if (d1 === 7 && this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime((d2 / 127) * 0.25, this.ctx.currentTime, 0.015);
      }
    }
  }

  allNotesOff(): void {
    for (const key of Array.from(this.voices.keys())) {
      this.stopVoice(key);
    }
  }

  dispose(): void {
    this.allNotesOff();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.filter = null;
      this.masterGain = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      const ctx = new AudioCtor();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3200;
      filter.Q.value = 1.5;

      const master = ctx.createGain();
      master.gain.value = 0.2;

      filter.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.filter = filter;
      this.masterGain = master;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private noteOn(channel: number, note: number, velocity: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.filter) return;

    const key = `${channel}:${note}`;
    this.stopVoice(key);

    const osc = ctx.createOscillator();
    osc.type = channel === 9 ? 'triangle' : 'sawtooth';
    osc.frequency.value = 440 * Math.pow(2, (note - 69) / 12);

    const gain = ctx.createGain();
    const peak = Math.max(0.05, (velocity / 127) * 0.3);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);

    osc.connect(gain);
    gain.connect(this.filter);
    osc.start(now);

    this.voices.set(key, { osc, gain });
  }

  private noteOff(channel: number, note: number): void {
    this.stopVoice(`${channel}:${note}`);
  }

  private stopVoice(key: string): void {
    const voice = this.voices.get(key);
    if (!voice || !this.ctx) return;
    this.voices.delete(key);

    const now = this.ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
      voice.osc.stop(now + 0.05);
    } catch {
      // Oscillator already stopped
    }
  }
}
