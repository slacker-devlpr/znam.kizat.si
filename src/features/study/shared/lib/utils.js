// Skupne pomožne funkcije aplikacije.

// Število elementov, ki naj jih skelet prikaže, si zapomnimo med obiski.
const MAX_SKELETON_ITEMS = 30;

export function readSkeletonCount(key, fallback = 4) {
  try {
    const raw = localStorage.getItem(key);
    if (raw != null) {
      const n = parseInt(raw, 10);
      if (Number.isInteger(n) && n >= 0) return Math.min(n, MAX_SKELETON_ITEMS);
    }
  } catch {
    /* ignore */
  }
  return fallback;
}

export function writeSkeletonCount(key, count) {
  if (!Number.isInteger(count) || count < 0) return;
  try {
    localStorage.setItem(key, String(count));
  } catch {
    /* ignore */
  }
}

export function makeId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getHorizontalSwipeDirection(start, end) {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  if (Math.abs(deltaX) < 60 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.25) return null;
  return deltaX < 0 ? 'left' : 'right';
}

// Vodoravni poteg znotraj široke tabele, bloka kode ipd. pripada temu elementu
// in ne sme zapreti pogovora ali zamenjati strani. Poiščemo prednika, ki se
// dejansko drsi vodoravno (ima overflow in večjo vsebino od vidne širine).
export function isInsideHorizontalScroller(
  target,
  readStyle = (node) => window.getComputedStyle(node),
  root = typeof document !== 'undefined' ? document.body : null
) {
  let node = target && target.nodeType === 1 ? target : null;
  while (node && node !== root) {
    const { overflowX } = readStyle(node);
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      node.scrollWidth > node.clientWidth + 1
    ) {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

export function cardCountWord(count) {
  return count === 1 ? 'flashcard' : count === 2 ? 'flashcarda' : 'flashcardov';
}

export function cardCountLabel(count) {
  return `${count} ${cardCountWord(count)}`;
}

export function hoursLabel(n) {
  if (typeof n !== 'number' || n <= 0) return 'čez manj kot 1 uro';
  const d = n % 100;
  if (d === 1) return 'čez 1 uro';
  if (d === 2) return `čez ${n} uri`;
  if (d === 3 || d === 4) return `čez ${n} ure`;
  return `čez ${n} ur`;
}

// Naključno premeša seznam (Fisher–Yates) in vrne novo polje.
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Modeli včasih namesto dolarskih oklepajev vrnejo \[ ... \] ali \( ... \).
// Za remark-math jih pretvorimo v $$ ... $$ oziroma $ ... $.
export function fixMathDelimiters(text) {
  if (!text) return text;
  return text
    .replaceAll('\\[', () => '$$')
    .replaceAll('\\]', () => '$$')
    .replaceAll('\\(', () => '$')
    .replaceAll('\\)', () => '$');
}
