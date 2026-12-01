import { ApiError } from '../accounts/users.js';
import { isDeckColor } from '../../shared/deckColors.js';
import { normalizeCloze } from '../../shared/cloze.js';

export const MAX_DECK_NAME = 100;
export const MAX_CARD_TEXT = 4000;
export const MAX_CHAT_TITLE = 100;
export const MAX_MESSAGE_TEXT = 20000;
export const MAX_IMAGE_CHARS = 8_000_000;
export const MAX_AI_INPUT_CHARS = 16000; // skupna dolžina vhoda v model (zgodovina)
export const MAX_CARD_TUTOR_MESSAGES = 100; // največ sporočil v pogovoru o kartici
export const CARD_TYPES = new Set(['oneway', 'twoway', 'cloze']);

export function isCardType(type) {
  return CARD_TYPES.has(type);
}

export function cleanText(value, maxLen) {
  return typeof value === 'string' ? value.slice(0, maxLen) : '';
}

// Omeji identifikatorje (id), ki jih pošlje odjemalec, na varno dolžino.
export function cleanId(value) {
  return typeof value === 'string' ? value.slice(0, 64) : '';
}

// Prebere celo število iz poizvedbe (npr. ?limit=20&offset=40) in ga omeji na
// dovoljeno območje; neveljavna vrednost vrne privzeto.
export function cleanPageNumber(value, { fallback = 0, min = 0, max = 100 } = {}) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

// Preveri in normalizira barvo kompleta (ena od barv v shared/deckColors.js).
export function cleanDeckColor(value) {
  const id = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return isDeckColor(id) ? id : '';
}

export function cleanCardInput(card) {
  const type = card?.type == null ? 'oneway' : card.type;
  if (!CARD_TYPES.has(type)) throw new ApiError(400, 'Neveljavna vrsta flashcarda.');

  let front = cleanText(card?.front, MAX_CARD_TEXT);
  let back = cleanText(card?.back, MAX_CARD_TEXT);
  if (type === 'cloze') ({ front, back } = normalizeCloze(front, back));

  if (type === 'cloze' && (!back || front.split(back).length !== 2)) {
    throw new ApiError(400, 'Odgovor pri kartici »Dopolni« mora biti v stavku natanko enkrat.');
  }

  return {
    id: cleanId(card?.id),
    front,
    back,
    type,
    score: card?.score != null ? card.score : 0,
  };
}

function hasCompletedWebSearch(steps) {
  return Array.isArray(steps) && steps.some((step) =>
    Array.isArray(step?.calls) && step.calls.some((call) =>
      call?.type === 'deepseek_web_search' &&
      call.status === 'completed' &&
      call.action?.type === 'search'
    )
  );
}

// Sestavi vhod za model iz zgodovine pogovora, pri čemer omeji skupno dolžino
// (novejša sporočila imajo prednost), da ne presežemo konteksta modela.
export function buildAiInput(messages) {
  const mapped = [];
  for (const message of messages) {
    mapped.push({
      role: message.role,
      text: message.text || '',
      image: message.image || null,
      citations: message.role === 'assistant' && Array.isArray(message.citations)
        ? message.citations
        : [],
      searched: message.role === 'assistant' && hasCompletedWebSearch(message.serverToolCalls),
      ...(Array.isArray(message.serverToolCalls) && message.serverToolCalls.length
        ? { serverToolCalls: message.serverToolCalls }
        : {}),
    });
    if (message.role === 'assistant' && message.deckActionDecision) {
      const count = Array.isArray(message.deckAction?.cards)
        ? message.deckAction.cards.length
        : 0;
      const target =
        message.deckAction?.type === 'create_deck'
          ? `ustvarjanje novega kompleta z ${count} karticami`
          : `dodajanje ${count} kartic v obstoječi komplet`;
      const decision = message.deckActionDecision === 'accepted'
        ? `Sprejel sem Tutorjev predlog za ${target}.`
        : `Zavrnil sem Tutorjev predlog za ${target}; spremembe niso bile izvedene.`;
      const outcome =
        message.deckActionDecision === 'accepted' && message.deckActionApplied === false
          ? ' Predloga žal ni bilo mogoče uveljaviti.'
          : '';
      mapped.push({ role: 'user', text: `${decision}${outcome}`, image: null });
    }
  }
  let total = 0;
  const kept = [];
  for (let i = mapped.length - 1; i >= 0; i--) {
    const { citations = [], searched = false, ...m } = mapped[i];
    const len = m.text.length + (m.image ? m.image.length : 0);
    if (kept.length > 0 && total + len > MAX_AI_INPUT_CHARS) break;
    if (citations.length) {
      const sources = `\n\nViri tega odgovora (naslovi in povezave, ne vsebina strani): ${JSON.stringify(citations)}`;
      const omitted = '\n\nViri tega odgovora so izpuščeni zaradi omejitve konteksta.';
      const available = MAX_AI_INPUT_CHARS - total - len;
      if (sources.length <= available) m.text += sources;
      else if (omitted.length <= available) m.text += omitted;
    }
    if (searched) {
      const provenance = '\n\n[Podatek o tem odgovoru: spletno iskanje je bilo izvedeno. To samo po sebi ne pomeni, da je bila vsaka navedena stran odprta.]';
      if (total + m.text.length + (m.image ? m.image.length : 0) + provenance.length <= MAX_AI_INPUT_CHARS) {
        m.text += provenance;
      }
    }
    kept.unshift(m);
    total += m.text.length + (m.image ? m.image.length : 0);
  }
  return kept;
}

// Preveri in normalizira kontekst kartice za pomoč tutorja med vadbo.
// Vrne null, če kartica nima obeh strani.
export function cleanCardTutorContext(card) {
  if (!card || typeof card !== 'object') return null;
  let front = cleanText(card.front, MAX_CARD_TEXT);
  let back = cleanText(card.back, MAX_CARD_TEXT);
  if (!front || !back) return null;

  const type = CARD_TYPES.has(card.type) ? card.type : 'oneway';
  if (type === 'cloze') ({ front, back } = normalizeCloze(front, back));

  return {
    deckName: cleanText(card.deckName, MAX_DECK_NAME),
    front,
    back,
    type,
    visibleSide: card.visibleSide === 'back' ? 'back' : 'front',
    revealed: card.revealed === true,
  };
}

// Pogovor o kartici ostane na odjemalcu; strežnik preveri vsako sporočilo in
// skupno dolžino omeji (novejša sporočila imajo prednost).
export function cleanCardTutorHistory(messages) {
  const list = Array.isArray(messages) ? messages.slice(-MAX_CARD_TUTOR_MESSAGES) : [];
  const cleaned = [];
  for (const message of list) {
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue;
    const text = cleanText(message.text, MAX_MESSAGE_TEXT);
    if (!text.trim()) continue;
    cleaned.push({ role: message.role, text, image: null });
  }
  return buildAiInput(cleaned);
}

// Pretočni odgovor za Tutorja (NDJSON: en dogodek na vrstico) s shranjevanjem
// sporočil v bazo, tako da ima vsak uporabnik svojo zgodovino pogovorov.
