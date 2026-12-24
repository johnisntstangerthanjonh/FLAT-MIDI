import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_OPTIONS, getNextTheme, parseStoredTheme } from './theme';

test('parseStoredTheme defaults to roland for invalid or missing values', () => {
  assert.equal(parseStoredTheme(undefined), 'roland');
  assert.equal(parseStoredTheme(null), 'roland');
  assert.equal(parseStoredTheme('unknown'), 'roland');
  assert.equal(parseStoredTheme('roland'), 'roland');
  assert.equal(parseStoredTheme('studio'), 'studio');
});

test('getNextTheme alternates cleanly between roland and studio', () => {
  assert.equal(getNextTheme('roland'), 'studio');
  assert.equal(getNextTheme('studio'), 'roland');
});

test('THEME_OPTIONS defines distinct theme-color values for both variants', () => {
  assert.notEqual(THEME_OPTIONS.roland.themeColor, THEME_OPTIONS.studio.themeColor);
  assert.notEqual(THEME_OPTIONS.roland.swatchAccent, THEME_OPTIONS.studio.swatchAccent);
});
