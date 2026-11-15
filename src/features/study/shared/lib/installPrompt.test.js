import assert from 'node:assert/strict';
import test from 'node:test';
import { getInstallPlatform, shouldShowInstallPrompt } from './installPrompt.js';

function media(values = {}) {
  return (query) => ({ matches: values[query] === true });
}

test('shows the prompt on Apple touch devices in browser mode', () => {
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 1 },
      media({ '(any-pointer: coarse)': true })
    ),
    true
  );
});

test('does not show the prompt in standalone app mode', () => {
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 1 },
      media({ '(display-mode: standalone)': true })
    ),
    false
  );
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 1 },
      media({ '(display-mode: minimal-ui)': true })
    ),
    false
  );
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 1, standalone: true },
      media()
    ),
    false
  );
});

test('does not show the prompt on Android or devices without touch input', () => {
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 },
      media({ '(any-pointer: coarse)': true })
    ),
    false
  );
  assert.equal(
    shouldShowInstallPrompt(
      { userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 0 },
      media()
    ),
    false
  );
});

test('detects iOS, Android, and other platforms for tailored instructions', () => {
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (iPhone)' }), 'ios');
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 15)' }), 'android');
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (Tablet)' }), 'other');
});
