import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCC,
  buildNoteOff,
  buildNoteOn,
  buildPanicMessages,
  clamp7,
  clampChannel,
  computeVelocityFromY,
  formatMidiMessage,
  noteName,
  resolveChannel,
} from './protocol';

test('clamp7 and clampChannel enforce MIDI bounds', () => {
  assert.equal(clamp7(-5), 0);
  assert.equal(clamp7(200), 127);
  assert.equal(clamp7(64.6), 65);
  assert.equal(clampChannel(0), 1);
  assert.equal(clampChannel(17), 16);
  assert.equal(clampChannel(10), 10);
});

test('resolveChannel falls back to global when 0', () => {
  assert.equal(resolveChannel(0, 5), 5);
  assert.equal(resolveChannel(10, 5), 10);
});

test('noteName formats standard MIDI note names (60 = C4)', () => {
  assert.equal(noteName(36), 'C2');
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(61), 'C#4');
  assert.equal(noteName(127), 'G9');
});

test('message builders encode accurate 3-byte MIDI packets', () => {
  assert.deepEqual(buildNoteOn(1, 60, 100), [0x90, 60, 100]);
  assert.deepEqual(buildNoteOn(10, 36, 127), [0x99, 36, 127]);
  assert.deepEqual(buildNoteOff(2, 64), [0x81, 64, 0]);
  assert.deepEqual(buildCC(16, 74, 80), [0xBF, 74, 80]);
});

test('buildPanicMessages clears sustain, all notes, and all sound on all 16 channels', () => {
  const msgs = buildPanicMessages();
  assert.equal(msgs.length, 48);
  assert.deepEqual(msgs[0], [0xB0, 64, 0]);
  assert.deepEqual(msgs[1], [0xB0, 123, 0]);
  assert.deepEqual(msgs[2], [0xB0, 120, 0]);
  assert.deepEqual(msgs[45], [0xBF, 64, 0]);
  assert.deepEqual(msgs[46], [0xBF, 123, 0]);
  assert.deepEqual(msgs[47], [0xBF, 120, 0]);
});

test('computeVelocityFromY respects fixed and pos-y modes', () => {
  assert.equal(computeVelocityFromY(0.1, 'fixed', 95), 95);
  assert.equal(computeVelocityFromY(0, 'pos-y', 95), 24);
  assert.equal(computeVelocityFromY(1, 'pos-y', 95), 127);
  assert.ok(computeVelocityFromY(0.5, 'pos-y', 95) > 70);
});

test('formatMidiMessage prints readable compact monitor strings', () => {
  assert.equal(formatMidiMessage([0x90, 60, 100]), 'CH1 ON C4(60) V100');
  assert.equal(formatMidiMessage([0x80, 60, 0]), 'CH1 OFF C4(60)');
  assert.equal(formatMidiMessage([0xB1, 74, 64]), 'CH2 CC74 64');
});
