import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPwaPlatform,
  getInstallGuideSteps,
  getPwaStatusSummary,
  isPreviewEnvironment,
} from './pwaStatus';

test('isPreviewEnvironment detects iframe and preview hostnames', () => {
  assert.equal(isPreviewEnvironment('flat-midi.app', true), true);
  assert.equal(isPreviewEnvironment('ais-dev-abc.europe-west2.run.app', false), true);
  assert.equal(isPreviewEnvironment('ais-pre-abc.europe-west2.run.app', false), true);
  assert.equal(isPreviewEnvironment('flat-midi.app', false), false);
  assert.equal(isPreviewEnvironment('127.0.0.1', false), false);
});

test('detectPwaPlatform detects android, ios, and desktop correctly', () => {
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (Linux; Android 14; ELI-NX9) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'
    ),
    'android'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'
    ),
    'ios'
  );
  assert.equal(
    detectPwaPlatform(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
    ),
    'desktop'
  );
});

test('getPwaStatusSummary hides install button when already installed', () => {
  const summary = getPwaStatusSummary({
    isInstalled: true,
    isInstallable: false,
    platform: 'android',
    isOnline: false,
    swReady: true,
  });
  assert.equal(summary.modeLabel, 'УСТАНОВЛЕНО (STANDALONE)');
  assert.equal(summary.cacheLabel, 'КЭШ ГОТОВ (ОФФЛАЙН)');
  assert.equal(summary.networkLabel, 'ОФФЛАЙН');
  assert.equal(summary.primaryActionLabel, null);
});

test('getPwaStatusSummary returns direct install label when prompt is available', () => {
  const summary = getPwaStatusSummary({
    isInstalled: false,
    isInstallable: true,
    platform: 'android',
    isOnline: true,
    swReady: true,
  });
  assert.equal(summary.primaryActionLabel, 'УСТАНОВИТЬ НА ANDROID');
});

test('getInstallGuideSteps returns 3 actionable steps for android and ios', () => {
  const androidSteps = getInstallGuideSteps('android');
  const iosSteps = getInstallGuideSteps('ios');
  assert.equal(androidSteps.length, 3);
  assert.equal(iosSteps.length, 3);
  assert.match(androidSteps[1].detail, /Установить приложение/);
  assert.match(iosSteps[2].detail, /На экран «Домой»/);
});
