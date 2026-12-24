import assert from 'node:assert/strict';
import test from 'node:test';
import { BUTTON_COUNT, createDefaultButtonsPreset, isValidButtonConfig } from './buttons';
import {
  buildModWaveformPoints,
  computeModStep,
  createDefaultModPreset,
  createInitialModRuntimeState,
  divisionBeats,
  evaluateModWaveform,
} from './modEngine';
import { DEFAULT_PRESET, clonePreset, parsePreset, serializePreset } from './presets';
import { buildProgramChange, formatMidiMessage } from './protocol';

test('buildProgramChange emits spec-compliant 2-byte MIDI packet and formats cleanly', () => {
  const msg = buildProgramChange(3, 17);
  assert.deepEqual(msg, [0xc2, 17]);
  assert.equal(msg.length, 2);
  assert.equal(formatMidiMessage(msg), 'CH3 PC 17');
});

test('default buttons preset has 16 valid entries and survives JSON round-trip', () => {
  const btns = createDefaultButtonsPreset();
  assert.equal(btns.length, BUTTON_COUNT);
  assert.ok(btns.every(isValidButtonConfig));

  const parsed = parsePreset(serializePreset(DEFAULT_PRESET));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.preset.buttons.length, BUTTON_COUNT);
    assert.equal(parsed.preset.buttons[0].label, 'SUSTAIN');
    assert.equal(parsed.preset.mod.slots.length, 4);
  }
});

test('modEngine evaluates waveforms accurately within [-1, 1]', () => {
  assert.ok(Math.abs(evaluateModWaveform('sine', 0)) < 1e-6);
  assert.ok(Math.abs(evaluateModWaveform('sine', 0.25) - 1) < 1e-6);
  assert.ok(Math.abs(evaluateModWaveform('sine', 0.75) + 1) < 1e-6);
  assert.equal(evaluateModWaveform('square', 0.1), 1);
  assert.equal(evaluateModWaveform('square', 0.8), -1);
  assert.ok(Math.abs(evaluateModWaveform('saw_up', 0) + 1) < 1e-6);
  assert.ok(Math.abs(evaluateModWaveform('saw_down', 0) - 1) < 1e-6);
  assert.equal(divisionBeats('1/1'), 4);
  assert.equal(divisionBeats('1/4'), 1);
  assert.equal(divisionBeats('1/16'), 0.25);
});

test('computeModStep advances phase, clamps CC, and suppresses duplicate sends', () => {
  const preset = createDefaultModPreset();
  const slot = { ...preset.slots[0], waveform: 'sine' as const, smoothing: 0, depthPct: 100, offset: 64, phaseDeg: 0 };
  const rt = createInitialModRuntimeState()[0];

  const r1 = computeModStep(slot, rt, 0, 120, 1, 1);
  assert.equal(r1.shouldSend, true);
  assert.equal(r1.ccValue, 64);

  // Zero dt -> identical CC -> suppressed
  const r2 = computeModStep(slot, rt, 0, 120, 1, 1);
  assert.equal(r2.shouldSend, false);

  // Advance quarter cycle at 120 BPM (1/1 = 4 beats = 2000ms -> 500ms = phase 0.25 -> peak!)
  const r3 = computeModStep(slot, rt, 500, 120, 1, 1);
  assert.equal(r3.shouldSend, true);
  assert.equal(r3.ccValue, 127);

  // Verify SVG points helper produces valid coordinate list
  const pts = buildModWaveformPoints(slot, 1, 160, 48, 16);
  assert.equal(pts.split(' ').length, 17);
});

test('parsePreset gracefully defaults missing buttons and mod on older presets', () => {
  const legacy = clonePreset(DEFAULT_PRESET) as unknown as Record<string, unknown>;
  delete legacy.buttons;
  delete legacy.mod;
  const parsed = parsePreset(JSON.stringify(legacy));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.preset.buttons.length, BUTTON_COUNT);
    assert.equal(parsed.preset.mod.slots.length, 4);
  }
});
