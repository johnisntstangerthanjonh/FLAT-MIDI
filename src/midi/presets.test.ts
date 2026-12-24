import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRESET, clonePreset, parsePreset, serializePreset } from './presets';

test('default preset serializes and parses cleanly round-trip', () => {
  const json = serializePreset(DEFAULT_PRESET);
  const result = parsePreset(json);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.preset, DEFAULT_PRESET);
  }
});

test('parsePreset rejects invalid JSON', () => {
  const result = parsePreset('{not-json');
  assert.equal(result.ok, false);
});

test('parsePreset rejects out-of-range MIDI values and wrong fader count', () => {
  const badChannel = clonePreset(DEFAULT_PRESET);
  badChannel.globalChannel = 20;
  assert.equal(parsePreset(serializePreset(badChannel)).ok, false);

  const badNote = clonePreset(DEFAULT_PRESET);
  badNote.pads.baseNote = 128;
  assert.equal(parsePreset(serializePreset(badNote)).ok, false);

  const badCc = clonePreset(DEFAULT_PRESET);
  badCc.xy.xCc = -1;
  assert.equal(parsePreset(serializePreset(badCc)).ok, false);

  const badFaders = clonePreset(DEFAULT_PRESET);
  badFaders.faders = badFaders.faders.slice(0, 4);
  assert.equal(parsePreset(serializePreset(badFaders)).ok, false);
});

test('parsePreset loads legacy v1 presets without sensors section safely', () => {
  const legacy = { ...DEFAULT_PRESET } as Record<string, unknown>;
  delete legacy.sensors;
  const result = parsePreset(JSON.stringify(legacy));
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.preset.sensors.pitch.enabled, false);
    assert.equal(result.preset.sensors.hit.enabled, false);
  }
});
