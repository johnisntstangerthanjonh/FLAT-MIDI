import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SENSORS_PRESET,
  evaluateHit,
  mapProximityBinary,
  normalizeAngle,
  normalizeUnipolar,
  stepContinuousCc,
  wrapAngleDelta,
} from './sensorEngine';

test('wrapAngleDelta handles 0/360 seam cleanly', () => {
  assert.equal(wrapAngleDelta(5, 355), 10);
  assert.equal(wrapAngleDelta(355, 5), -10);
  assert.equal(wrapAngleDelta(90, 90), 0);
});

test('normalizeAngle applies deadzone around neutral center and clamps', () => {
  assert.equal(normalizeAngle(0, 45, 0.1), 0.5);
  assert.equal(normalizeAngle(3, 45, 0.1), 0.5); // inside deadzone (4.5 deg)
  assert.equal(normalizeAngle(45, 45, 0.1), 1);
  assert.equal(normalizeAngle(-45, 45, 0.1), 0);
  assert.equal(normalizeAngle(90, 45, 0.1), 1);
});

test('normalizeUnipolar zeros values below deadzone', () => {
  assert.equal(normalizeUnipolar(0.5, 20, 0.05), 0);
  assert.equal(normalizeUnipolar(20, 20, 0.05), 1);
  assert.ok(normalizeUnipolar(10, 20, 0.05) > 0.4);
});

test('stepContinuousCc smooths values, inverts, and suppresses duplicate CC', () => {
  const cfg = { ...DEFAULT_SENSORS_PRESET.pitch, enabled: true, smoothing: 0, invert: false };
  const first = stepContinuousCc(0.5, cfg, 1, { smoothed: 0, lastCc: null });
  assert.deepEqual(first.message, [0xB0, cfg.cc, 64]);

  const dup = stepContinuousCc(0.5, cfg, 1, first.nextState);
  assert.equal(dup.message, null);

  const inverted = stepContinuousCc(1, { ...cfg, invert: true }, 1, first.nextState);
  assert.deepEqual(inverted.message, [0xB0, cfg.cc, 0]);
});

test('evaluateHit emits Note On with velocity scaling and enforces cooldown', () => {
  const cfg = { ...DEFAULT_SENSORS_PRESET.hit, enabled: true, threshold: 14, cooldownMs: 120, note: 36 };
  const below = evaluateHit(10, 1000, 0, cfg, 10);
  assert.equal(below.triggered, false);

  const hit = evaluateHit(25, 1000, 0, cfg, 10);
  assert.equal(hit.triggered, true);
  assert.ok(hit.velocity >= 32 && hit.velocity <= 127);
  assert.deepEqual(hit.message, [0x99, 36, hit.velocity]);

  const cooldown = evaluateHit(30, 1050, 1000, cfg, 10);
  assert.equal(cooldown.triggered, false);
});

test('mapProximityBinary only outputs 0 or 127 and suppresses repeats', () => {
  const cfg = { ...DEFAULT_SENSORS_PRESET.proximity, enabled: true, cc: 64, invert: false };
  const near = mapProximityBinary(true, cfg, 1, null);
  assert.deepEqual(near.message, [0xB0, 64, 127]);

  const repeat = mapProximityBinary(true, cfg, 1, near.cc);
  assert.equal(repeat.message, null);

  const far = mapProximityBinary(false, cfg, 1, near.cc);
  assert.deepEqual(far.message, [0xB0, 64, 0]);
});
