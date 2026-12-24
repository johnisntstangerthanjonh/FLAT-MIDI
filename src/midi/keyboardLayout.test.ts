import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK_KEY_HEIGHT_RATIO,
  buildKeyboardLayout,
  computePadNote,
  hitTestKeyboard,
} from './keyboardLayout';

test('buildKeyboardLayout creates exact white and black keys for 2 octaves', () => {
  const layout = buildKeyboardLayout(3, 2); // C3..C5
  assert.equal(layout.minNote, 48); // C3
  assert.equal(layout.maxNote, 72); // C5
  assert.equal(layout.whiteKeys.length, 15);
  assert.equal(layout.blackKeys.length, 10);
});

test('hitTestKeyboard prioritizes black keys in upper region and white keys below', () => {
  const layout = buildKeyboardLayout(4, 1); // C4..C5 (8 white keys)
  const cSharpBoundary = 1 / 8; // boundary between C4 and D4

  // Inside upper region near C#/Db -> C#4 (61)
  assert.equal(hitTestKeyboard(layout, cSharpBoundary, BLACK_KEY_HEIGHT_RATIO * 0.5), 61);

  // Below black keys slightly left of boundary -> C4 (60)
  assert.equal(hitTestKeyboard(layout, cSharpBoundary - 0.01, 0.85), 60);

  // Below black keys slightly right of boundary -> D4 (62)
  assert.equal(hitTestKeyboard(layout, cSharpBoundary + 0.01, 0.85), 62);

  // Out of bounds -> null
  assert.equal(hitTestKeyboard(layout, -0.05, 0.5), null);
  assert.equal(hitTestKeyboard(layout, 1.05, 0.5), null);
  assert.equal(hitTestKeyboard(layout, 0.5, -0.1), null);
  assert.equal(hitTestKeyboard(layout, 0.5, 1.1), null);
});

test('computePadNote uses bottom-to-top MPC layout', () => {
  assert.equal(computePadNote(36, 3, 0), 36); // bottom-left
  assert.equal(computePadNote(36, 3, 3), 39); // bottom-right
  assert.equal(computePadNote(36, 0, 0), 48); // top-left
  assert.equal(computePadNote(36, 0, 3), 51); // top-right
});
