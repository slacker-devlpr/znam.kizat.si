const TEXT_INPUT_SELECTOR = [
  'input:not([type="hidden"]):not([type="file"]):not([type="button"])' +
    ':not([type="submit"]):not([type="reset"]):not([type="checkbox"])' +
    ':not([type="radio"]):not([type="range"]):not([type="color"])',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[contenteditable=""]',
].join(',');

const KEYBOARD_HEIGHT_THRESHOLD = 80;
const VIEWPORT_MARGIN = 16;

export function isTextInput(element) {
  return Boolean(element?.matches?.(TEXT_INPUT_SELECTOR));
}

export function isVirtualKeyboardOpen(hasFocusedInput, visibleHeight, peakHeight) {
  return Boolean(
    hasFocusedInput &&
    visibleHeight > 0 &&
    peakHeight - visibleHeight >= KEYBOARD_HEIGHT_THRESHOLD
  );
}

export function textInputVisibilityOffset(rect, viewport, margin = VIEWPORT_MARGIN) {
  const viewportTop = viewport.offsetTop ?? 0;
  const visibleTop = viewportTop + margin;
  const visibleBottom = viewportTop + viewport.height - margin;
  const visibleHeight = visibleBottom - visibleTop;

  if (visibleHeight <= 0 || rect.height > visibleHeight || rect.top < visibleTop) {
    return rect.top - visibleTop;
  }
  if (rect.bottom > visibleBottom) return rect.bottom - visibleBottom;
  return 0;
}

function getScrollableParent(element, win) {
  let parent = element.parentElement;
  while (parent) {
    const overflowY = win.getComputedStyle(parent).overflowY;
    if (
      /auto|scroll|overlay/.test(overflowY) &&
      parent.scrollHeight > parent.clientHeight
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

export function keepFocusedTextInputVisible(doc = document, win = window) {
  const element = doc.activeElement;
  if (!isTextInput(element)) return;

  const viewport = win.visualViewport ?? {
    height: win.innerHeight,
    offsetTop: 0,
  };
  const delta = textInputVisibilityOffset(element.getBoundingClientRect(), viewport);
  if (Math.abs(delta) < 1) return;

  const scrollParent = getScrollableParent(element, win);
  if (scrollParent) {
    const previous = scrollParent.scrollTop;
    scrollParent.scrollTop += delta;
    if (Math.abs(scrollParent.scrollTop - previous) >= 1) return;
  }

  win.scrollBy({ top: delta, behavior: 'auto' });
}

export function trackVisualViewport(win = window, doc = document) {
  const viewport = win.visualViewport;
  const root = doc.documentElement;
  let peakHeight = viewport?.height ?? win.innerHeight;
  let frame = null;
  let focusTimer = null;

  const scheduleVisibilityCheck = () => {
    if (frame != null) win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => {
      frame = null;
      keepFocusedTextInputVisible(doc, win);
    });
  };

  const update = () => {
    const activeInput = isTextInput(doc.activeElement);
    const height = viewport?.height ?? win.innerHeight;
    const offsetTop = viewport?.offsetTop ?? 0;
    if (!activeInput) peakHeight = Math.max(peakHeight, height);

    const keyboardOpen = isVirtualKeyboardOpen(activeInput, height, peakHeight);
    root.toggleAttribute('data-visual-keyboard-open', keyboardOpen);
    if (keyboardOpen) {
      root.style.setProperty('--app-viewport-height', `${height}px`);
      root.style.setProperty('--app-viewport-top', `${offsetTop}px`);
    } else {
      root.style.removeProperty('--app-viewport-height');
      root.style.removeProperty('--app-viewport-top');
    }
    scheduleVisibilityCheck();
  };

  const onFocusIn = () => {
    update();
    if (focusTimer != null) win.clearTimeout(focusTimer);
    focusTimer = win.setTimeout(scheduleVisibilityCheck, 250);
  };
  const onFocusOut = () => {
    if (focusTimer != null) win.clearTimeout(focusTimer);
    focusTimer = win.setTimeout(update, 0);
  };

  update();
  viewport?.addEventListener('resize', update);
  viewport?.addEventListener('scroll', update);
  win.addEventListener('resize', update);
  doc.addEventListener('focusin', onFocusIn, true);
  doc.addEventListener('focusout', onFocusOut, true);

  return () => {
    viewport?.removeEventListener('resize', update);
    viewport?.removeEventListener('scroll', update);
    win.removeEventListener('resize', update);
    doc.removeEventListener('focusin', onFocusIn, true);
    doc.removeEventListener('focusout', onFocusOut, true);
    if (frame != null) win.cancelAnimationFrame(frame);
    if (focusTimer != null) win.clearTimeout(focusTimer);
    root.removeAttribute('data-visual-keyboard-open');
    root.style.removeProperty('--app-viewport-height');
    root.style.removeProperty('--app-viewport-top');
  };
}
