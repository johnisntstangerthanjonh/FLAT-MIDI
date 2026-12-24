import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MCU_NOTES,
  applyMcuFeedback,
  buildMcuFader,
  buildMcuNote,
  createInitialMcuState,
  parsePitchBend14,
} from './mcuProtocol';
import { buildChordPads, computeStrumDelayMs } from './chords';
import { buildArpSequence, computeArpStepFeel, divisionMs, pickNextArpNote } from './arpEngine';
import { MpeAllocator, buildChannelPressure, buildPitchBendSemitones } from './mpe';
import {
  computeSeqHit,
  computeSeqStepTimingMs,
  createDefaultSequencerPreset,
  stepIntervalMs,
} from './sequencer';

test('MCU encodes 14-bit fader Pitch Bend and parses feedback cleanly', () => {
  const pkt = buildMcuFader(2, 16383);
  assert.equal(pkt[0], 0xE2);
  assert.equal(parsePitchBend14(pkt[1], pkt[2] ?? 0), 16383);

  assert.deepEqual(buildMcuNote(MCU_NOTES.PLAY, true), [0x90, 94, 127]);
  assert.deepEqual(buildMcuNote(MCU_NOTES.PLAY, false), [0x80, 94, 0]);

  const initial = createInitialMcuState();
  const afterMute = applyMcuFeedback(initial, [0x90, MCU_NOTES.MUTE_BASE + 1, 127]);
  assert.ok(afterMute);
  assert.equal(afterMute.strips[1].mute, true);

  const afterFader = applyMcuFeedback(afterMute, [0xE0, 0x00, 0x40]);
  assert.ok(afterFader);
  assert.equal(afterFader.strips[0].fader, 8192);

  // Touched fader ignores incoming feedback
  const touched = {
    ...afterFader,
    strips: afterFader.strips.map((s, i) => (i === 0 ? { ...s, touched: true } : s)),
  };
  assert.equal(applyMcuFeedback(touched, [0xE0, 0x7F, 0x7F]), null);
});

test('buildChordPads generates diatonic C major triads and inversions', () => {
  const pads = buildChordPads(0, 'major', 4, 'triad', 0);
  assert.equal(pads.length, 8);
  assert.equal(pads[0].symbol, 'C');
  assert.deepEqual(pads[0].notes, [60, 64, 67]);
  assert.equal(pads[1].symbol, 'Dm');
  assert.deepEqual(pads[1].notes, [62, 65, 69]);

  const inv1 = buildChordPads(0, 'major', 4, 'triad', 1);
  assert.deepEqual(inv1[0].notes, [64, 67, 72]);

  // First chord note fires immediately; jitter stays bounded
  assert.equal(computeStrumDelayMs(0, 40, 20, () => 0.9), 0);
  assert.equal(computeStrumDelayMs(1, 40, 20, () => 1), 60);
  assert.equal(computeStrumDelayMs(1, 40, 20, () => 0), 20);
});

test('arpEngine expands octaves, sequences patterns, and humanizes feel', () => {
  assert.equal(divisionMs(120, '1/8'), 250);
  assert.deepEqual(buildArpSequence([64, 60, 67], 'up', 1), [60, 64, 67]);
  assert.deepEqual(buildArpSequence([60, 64, 67], 'down', 1), [67, 64, 60]);
  assert.deepEqual(buildArpSequence([60, 64, 67], 'up-down', 1), [60, 64, 67, 64]);
  assert.equal(pickNextArpNote([60, 64, 67], 4, 'up'), 64);

  const feelHigh = computeArpStepFeel(
    {
      bpm: 120,
      division: '1/16',
      stepIndex: 0,
      swing: 0.4,
      gatePct: 50,
      gateRndPct: 10,
      velocity: 90,
      velRnd: 20,
      timeRndMs: 10,
      probability: 100,
    },
    () => 1
  );
  assert.equal(feelHigh.trigger, true);
  assert.equal(feelHigh.velocity, 110);
  assert.ok(feelHigh.intervalMs > 125);
});

test('sequencer stepIntervalMs applies balanced swing and humanizes hits', () => {
  const even = stepIntervalMs(120, 0, 0.5);
  const odd = stepIntervalMs(120, 1, 0.5);
  assert.ok(even > odd);
  assert.equal(Math.round(even + odd), 250);

  const seq = createDefaultSequencerPreset();
  seq.tracks[0].velocities[0] = 80;
  const hit = computeSeqHit(seq.tracks[0], 0, 15, 100, () => 0);
  assert.equal(hit.trigger, true);
  assert.equal(hit.velocity, 65);
  assert.ok(computeSeqStepTimingMs(120, 0, 0, 10, () => 1) === 135);
});

test('MpeAllocator assigns distinct member channels and emits spec-compliant 2-byte AT', () => {
  const alloc = new MpeAllocator();
  const c1 = alloc.allocate(1);
  const c2 = alloc.allocate(2);
  assert.equal(c1, 2);
  assert.equal(c2, 3);
  assert.equal(alloc.release(1), 2);
  assert.equal(alloc.allocate(3), 4);

  const center = buildPitchBendSemitones(2, 0, 48);
  assert.equal(center[0], 0xE1);
  assert.equal(center.length, 3);
  assert.equal(parsePitchBend14(center[1], center[2] ?? 0), 8192);

  // Channel Pressure (0xDn) MUST be 2 bytes so Web MIDI never throws TypeError
  const at = buildChannelPressure(2, 99);
  assert.deepEqual(at, [0xD1, 99]);
  assert.equal(at.length, 2);
});
