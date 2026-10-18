// Skupne pomožne funkcije aplikacije.

export function makeId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function cardCountLabel(count) {
  const word = count === 1 ? 'flashcard' : count === 2 ? 'flashcarda' : 'flashcardov';
  return `${count} ${word}`;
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
