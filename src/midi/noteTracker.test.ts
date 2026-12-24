import test from 'node:test';
import assert from 'node:assert/strict';
import { NoteTracker } from './noteTracker';

test('supports 10 simultaneous touches independently', () => {
  const tracker = new NoteTracker();
  for (let i = 0; i < 10; i++) {
    const out = tracker.press(i + 1, 1, 60 + i, 100);
    assert.deepEqual(out, [[0x90, 60 + i, 100]]);
  }
  assert.equal(tracker.getActiveCount(), 10);
  assert.equal(tracker.getPointerCount(), 10);

  for (let i = 0; i < 10; i++) {
    const out = tracker.release(i + 1);
    assert.deepEqual(out, [[0x80, 60 + i, 0]]);
  }
  assert.equal(tracker.getActiveCount(), 0);
  assert.equal(tracker.getPointerCount(), 0);
});

test('two fingers pressing same note only emit note-off after last lifts', () => {
  const tracker = new NoteTracker();
  assert.deepEqual(tracker.press(1, 1, 60, 100), [[0x90, 60, 100]]);
  assert.deepEqual(tracker.press(2, 1, 60, 110), []);
  assert.equal(tracker.getActiveCount(), 1);
  assert.equal(tracker.getPointerCount(), 2);

  assert.deepEqual(tracker.release(1), []);
  assert.equal(tracker.isNoteActive(1, 60), true);

  assert.deepEqual(tracker.release(2), [[0x80, 60, 0]]);
  assert.equal(tracker.isNoteActive(1, 60), false);
});

test('glissando across multiple keys leaves zero stuck notes', () => {
  const tracker = new NoteTracker();
  const sequence = [60, 62, 64, 65, 67, 69];

  const first = tracker.press(42, 1, sequence[0], 90);
  assert.deepEqual(first, [[0x90, 60, 90]]);

  for (let i = 1; i < sequence.length; i++) {
    const events = tracker.move(42, 1, sequence[i], 90);
    assert.deepEqual(events, [
      [0x80, sequence[i - 1], 0],
      [0x90, sequence[i], 90],
    ]);
    assert.equal(tracker.getActiveCount(), 1);
  }

  // Sliding outside keyboard passes null and releases current note
  const off = tracker.move(42, 1, null, 90);
  assert.deepEqual(off, [[0x80, 69, 0]]);
  assert.equal(tracker.getActiveCount(), 0);
  assert.equal(tracker.getPointerCount(), 0);
});

test('releaseAll emits note-off for every held note and clears state', () => {
  const tracker = new NoteTracker();
  tracker.press(1, 1, 48, 100);
  tracker.press(2, 1, 52, 100);
  tracker.press(3, 10, 36, 120);
  tracker.press(4, 1, 48, 100); // duplicate ref on same note

  const events = tracker.releaseAll();
  assert.equal(events.length, 3);
  assert.equal(tracker.getActiveCount(), 0);
  assert.equal(tracker.getPointerCount(), 0);

  // Calling again is a clean no-op
  assert.deepEqual(tracker.releaseAll(), []);
});
