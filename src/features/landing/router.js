// Minimalen odjemalski usmerjevalnik za javne strani (brez dodatnih odvisnosti).
// Uporablja History API; položaj drsenja si zapomni za vsak vnos zgodovine.
import { useMemo, useSyncExternalStore } from 'react';
import { normalizePath } from './routes.js';

const NAV_EVENT = 'znam:navigate';

let tick = 0;
let lastType = 'initial';
const scrollPositions = new Map();

function makeKey() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function currentKey() {
  if (typeof window === 'undefined') return null;
  const state = window.history.state;
  if (state && typeof state === 'object' && state.znamKey) return state.znamKey;
  const key = makeKey();
  window.history.replaceState({ ...(state || {}), znamKey: key }, '');
  return key;
}

function rememberScroll() {
  scrollPositions.set(currentKey(), window.scrollY);
}

function urlOf(location) {
  return `${normalizePath(location.pathname)}${location.search}${location.hash}`;
}

function subscribe(callback) {
  const onPop = () => {
    lastType = 'pop';
    tick += 1;
    callback();
  };
  window.addEventListener('popstate', onPop);
  window.addEventListener(NAV_EVENT, callback);
  return () => {
    window.removeEventListener('popstate', onPop);
    window.removeEventListener(NAV_EVENT, callback);
  };
}

const getSnapshot = () => `${tick}|${urlOf(window.location)}`;
const getServerSnapshot = () => '0|/';

// Vrne { pathname, search, hash, tick } in se osveži ob vsaki navigaciji.
export function useLocation() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => {
    const separator = snapshot.indexOf('|');
    const url = new URL(snapshot.slice(separator + 1), 'https://znam.local');
    return {
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      tick: Number(snapshot.slice(0, separator)),
    };
  }, [snapshot]);
}

export function navigate(to, { replace = false } = {}) {
  const url = new URL(to, window.location.origin);
  const next = `${normalizePath(url.pathname)}${url.search}${url.hash}`;
  const same = next === urlOf(window.location);

  if (!replace && !same) rememberScroll();
  const state = { znamKey: replace || same ? currentKey() : makeKey() };
  if (replace || same) {
    window.history.replaceState(state, '', next);
  } else {
    window.history.pushState(state, '', next);
  }
  lastType = 'push';
  tick += 1;
  window.dispatchEvent(new Event(NAV_EVENT));
}

// 'initial' | 'push' | 'pop' — kako je nastala trenutna navigacija.
export function getNavigationType() {
  return lastType;
}

export function getSavedScroll() {
  return scrollPositions.get(currentKey()) ?? 0;
}

export function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
