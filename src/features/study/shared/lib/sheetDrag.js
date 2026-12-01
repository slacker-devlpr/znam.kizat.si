const CLOSE_DISTANCE = 88;
const FLICK_DISTANCE = 14;
const FLICK_VELOCITY = 0.65;

function canScrollUp(target, sheet) {
  for (let element = target; element && element !== sheet; element = element.parentElement) {
    if (
      element.scrollHeight > element.clientHeight &&
      element.scrollTop > 0 &&
      /^(auto|scroll|overlay)$/.test(window.getComputedStyle(element).overflowY)
    ) {
      return true;
    }
  }
  return false;
}

export function attachSheetDrag(sheet, { canStart, onStart, onMove, onFinish }) {
  let drag = null;

  const finish = (event, cancelled = false) => {
    if (!drag) return;
    const current = drag;
    const touch = Array.from(event.changedTouches).find((item) => item.identifier === current.id);
    if (!touch && !cancelled) return;
    drag = null;
    if (!current.active) return;
    if (!cancelled && event.cancelable) event.preventDefault();

    const now = performance.now();
    const y = touch?.clientY ?? current.lastY;
    const offset = Math.max(0, y - current.startY);
    const elapsed = now - current.lastTime;
    const movement = y - current.lastY;
    const velocity = elapsed > 0 && movement !== 0
      ? movement / elapsed
      : now - current.velocityTime <= 100 ? current.velocity : 0;
    onFinish(offset, !cancelled && canStart() && (
      offset >= CLOSE_DISTANCE || (offset >= FLICK_DISTANCE && velocity >= FLICK_VELOCITY)
    ));
  };

  const onTouchStart = (event) => {
    if (drag && event.touches.length !== 1) {
      finish(event, true);
      return;
    }
    if (drag || event.touches.length !== 1 || !canStart()) return;
    const target = event.target;
    if (
      !(target instanceof Element) ||
      target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"]')
    ) return;
    const touch = event.touches[0];
    drag = {
      id: touch.identifier,
      target,
      startX: touch.clientX,
      startY: touch.clientY,
      lastY: touch.clientY,
      lastTime: performance.now(),
      velocity: 0,
      velocityTime: 0,
      active: false,
    };
  };

  const onTouchMove = (event) => {
    if (!drag) return;
    if (!canStart() || !event.cancelable) {
      finish(event, true);
      return;
    }
    if (event.touches.length !== 1) {
      finish(event, true);
      return;
    }
    const touch = Array.from(event.touches).find((item) => item.identifier === drag.id);
    if (!touch) {
      finish(event, true);
      return;
    }
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (!drag.active) {
      if (dx === 0 && dy === 0) return;
      if (dy <= 0 || Math.abs(dx) >= dy || canScrollUp(drag.target, sheet)) {
        drag = null;
        return;
      }
      drag.active = true;
      onStart();
    }
    if (event.cancelable) event.preventDefault();
    const now = performance.now();
    const elapsed = now - drag.lastTime;
    const movement = touch.clientY - drag.lastY;
    if (elapsed > 0 && movement !== 0) {
      drag.velocity = movement / elapsed;
      drag.velocityTime = now;
    }
    drag.lastY = touch.clientY;
    drag.lastTime = now;
    onMove(Math.max(0, dy));
  };

  const onTouchEnd = (event) => finish(event);
  const onTouchCancel = (event) => finish(event, true);
  sheet.addEventListener('touchstart', onTouchStart, { passive: true });
  sheet.addEventListener('touchmove', onTouchMove, { passive: false });
  sheet.addEventListener('touchend', onTouchEnd, { passive: false });
  sheet.addEventListener('touchcancel', onTouchCancel, { passive: false });
  return () => {
    sheet.removeEventListener('touchstart', onTouchStart);
    sheet.removeEventListener('touchmove', onTouchMove);
    sheet.removeEventListener('touchend', onTouchEnd);
    sheet.removeEventListener('touchcancel', onTouchCancel);
  };
}
