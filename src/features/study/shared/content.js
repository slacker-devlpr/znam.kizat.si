// Besedilo aplikacije (vse na enem mestu).

export {
  TOKEN_CAP,
  TOKEN_START,
  TOKEN_DAILY,
  TUTOR_COST,
  EXTRACT_COST,
} from '../../../../shared/accountLimits.js';

export const nav = [
  { id: 'decks', label: 'Flashcards', icon: 'layers' },
  { id: 'tutor', label: 'Tutor', icon: 'bot' },
  { id: 'settings', label: 'Nastavitve', icon: 'settings' },
];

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
