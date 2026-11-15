import assert from 'node:assert/strict';
import test from 'node:test';
import { getInstallPlatform, shouldShowInstallPrompt } from './installPrompt.js';

function media(values = {}) {
  return (query) => ({ matches: values[query] === true });
}

test('shows the prompt on touch devices in browser mode', () => {
  assert.equal(
    shouldShowInstallPrompt({ maxTouchPoints: 1 }, media({ '(any-pointer: coarse)': true })),
    true
  );
});

test('does not show the prompt in standalone app mode', () => {
  assert.equal(
    shouldShowInstallPrompt({ maxTouchPoints: 1 }, media({ '(display-mode: standalone)': true })),
    false
  );
  assert.equal(
    shouldShowInstallPrompt({ maxTouchPoints: 1 }, media({ '(display-mode: minimal-ui)': true })),
    false
  );
  assert.equal(
    shouldShowInstallPrompt({ maxTouchPoints: 1, standalone: true }, media()),
    false
  );
});

test('does not show the prompt on devices without touch input', () => {
  assert.equal(shouldShowInstallPrompt({ maxTouchPoints: 0 }, media()), false);
});

test('detects iOS, Android, and other platforms for tailored instructions', () => {
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (iPhone)' }), 'ios');
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 15)' }), 'android');
  assert.equal(getInstallPlatform({ userAgent: 'Mozilla/5.0 (Tablet)' }), 'other');
});
