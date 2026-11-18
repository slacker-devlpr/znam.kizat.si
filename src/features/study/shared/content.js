// Besedilo aplikacije (vse na enem mestu).

export const nav = [
  { id: 'decks', label: 'Flashcards', icon: 'layers' },
  { id: 'tutor', label: 'Tutor', icon: 'bot' },
  { id: 'settings', label: 'Nastavitve', icon: 'settings' },
];

// Pravila sistema AI kreditov (usklajeno s strežnikom v server/accounts/users.js).
export const TOKEN_CAP = 40;
export const TOKEN_START = 40;
export const TOKEN_DAILY = 6;
export const TUTOR_COST = 1;
export const EXTRACT_COST = 2;

export function deckProgress(deck) {
  const total = deck.cards.length;
  const well = deck.cards.filter((c) => c.score === 2).length;
  const ok = deck.cards.filter((c) => c.score === 1).length;
  const poor = deck.cards.filter((c) => c.score === 0).length;
  // Napredek = povprečni nivo obvladanja (0–2) v odstotkih.
  const sum = deck.cards.reduce((acc, c) => acc + (c.score ?? 0), 0);
  const percent = total ? Math.round((sum / (total * 2)) * 100) : 0;
  return { total, well, ok, poor, percent };
}
