export function shouldShowInstallPrompt(navigator, matchMedia) {
  const hasTouchInput =
    navigator.maxTouchPoints > 0 ||
    navigator.userAgentData?.mobile === true ||
    matchMedia('(any-pointer: coarse)').matches;
  const isAppleMobile = getInstallPlatform(navigator) === 'ios';
  const isStandalone =
    navigator.standalone === true ||
    ['standalone', 'minimal-ui', 'fullscreen'].some((mode) =>
      matchMedia(`(display-mode: ${mode})`).matches
    );

  return isAppleMobile && hasTouchInput && !isStandalone;
}

export function getInstallPlatform(navigator) {
  const userAgent = navigator.userAgent || '';
  if (
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  ) {
    return 'ios';
  }
  if (/Android/i.test(userAgent) || /Android/i.test(navigator.userAgentData?.platform || '')) {
    return 'android';
  }
  return 'other';
}
