// Skupne pomožne funkcije aplikacije.

export function makeId(prefix = 'id') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function cardCountLabel(count) {
  const word = count === 1 ? 'flashcard' : count === 2 ? 'flashcarda' : 'flashcardov';
  return `${count} ${word}`;
}
