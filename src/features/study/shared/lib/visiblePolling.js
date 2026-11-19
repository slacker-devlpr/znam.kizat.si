export function startVisiblePolling(
  callback,
  {
    intervalMs,
    documentRef = globalThis.document,
    runImmediately = true,
    onError = (error) => console.error('Visible refresh failed.', error),
    setIntervalFn = globalThis.setInterval,
    clearIntervalFn = globalThis.clearInterval,
  } = {}
) {
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
    throw new RangeError('intervalMs must be a positive number.');
  }
  if (!documentRef?.addEventListener) {
    throw new Error('A document event target is required.');
  }

  let active = true;
  let running = false;
  let pending = false;

  const run = async () => {
    if (!active || documentRef.visibilityState === 'hidden') return;
    if (running) {
      pending = true;
      return;
    }

    running = true;
    try {
      await callback({ isActive: () => active });
    } catch (error) {
      onError(error);
    } finally {
      running = false;
      if (pending && active && documentRef.visibilityState !== 'hidden') {
        pending = false;
        void run();
      }
    }
  };

  const onVisibilityChange = () => {
    if (documentRef.visibilityState !== 'hidden') void run();
  };

  documentRef.addEventListener('visibilitychange', onVisibilityChange);
  const timer = setIntervalFn(() => void run(), intervalMs);
  if (runImmediately) void run();

  return () => {
    active = false;
    pending = false;
    clearIntervalFn(timer);
    documentRef.removeEventListener('visibilitychange', onVisibilityChange);
  };
}
