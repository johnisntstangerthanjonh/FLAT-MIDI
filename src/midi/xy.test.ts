import test from 'node:test';
import assert from 'node:assert/strict';
import { computeXyUpdate } from './xy';

test('X mode only updates and sends xCc even when Y changes', () => {
  const res = computeXyUpdate({
    mode: 'x',
    prev: { x: 64, y: 64 },
    nextRaw: { x: 90, y: 10 },
    channel: 1,
    xCc: 74,
    yCc: 1,
    lastSent: { x: 64, y: 64 },
  });
  assert.deepEqual(res.next, { x: 90, y: 64 });
  assert.deepEqual(res.messages, [[0xB0, 74, 90]]);
  assert.deepEqual(res.lastSent, { x: 90, y: 64 });
});

test('Y mode only updates and sends yCc even when X changes', () => {
  const res = computeXyUpdate({
    mode: 'y',
    prev: { x: 64, y: 64 },
    nextRaw: { x: 10, y: 100 },
    channel: 2,
    xCc: 74,
    yCc: 1,
    lastSent: { x: 64, y: 64 },
  });
  assert.deepEqual(res.next, { x: 64, y: 100 });
  assert.deepEqual(res.messages, [[0xB1, 1, 100]]);
  assert.deepEqual(res.lastSent, { x: 64, y: 100 });
});

test('XY mode suppresses redundant CC messages for unchanged axis', () => {
  const horiz = computeXyUpdate({
    mode: 'xy',
    prev: { x: 64, y: 64 },
    nextRaw: { x: 70, y: 64 },
    channel: 1,
    xCc: 74,
    yCc: 1,
    lastSent: { x: 64, y: 64 },
  });
  assert.deepEqual(horiz.messages, [[0xB0, 74, 70]]);

  const repeat = computeXyUpdate({
    mode: 'xy',
    prev: horiz.next,
    nextRaw: { x: 70, y: 64 },
    channel: 1,
    xCc: 74,
    yCc: 1,
    lastSent: horiz.lastSent,
  });
  assert.deepEqual(repeat.messages, []);
});
