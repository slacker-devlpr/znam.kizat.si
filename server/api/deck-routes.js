import {
  listDecks,
  createDeck,
  renameDeck,
  setDeckColor,
  deleteDeck,
  restoreDeck,
  addCards,
  getCard,
  updateCard,
  deleteCard,
  moveCard,
  applyScores,
  resetDeckProgress,
} from '../database/db.js';
import { readJson, sendJson, sendError } from './http.js';
import { rateLimit } from '../accounts/users.js';
import { RATE } from './rate-limits.js';
import { MAX_CARDS_PER_REQUEST } from '../../shared/deckLimits.js';
import { normalizeCloze } from '../../shared/cloze.js';
import {
  cleanText,
  cleanId,
  cleanCardInput,
  cleanDeckColor,
  isCardType,
  MAX_DECK_NAME,
  MAX_CARD_TEXT,
} from './validation.js';

export async function handleDeckRoutes({ req, res, seg, method, user }) {
  if (seg[0] === 'decks') {
    if (seg.length === 1 && method === 'GET') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      sendJson(res, 200, { decks: await listDecks(user.id) });
      return true;
    }

    if (seg.length === 1 && method === 'POST') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      await rateLimit(`deck:write:${user.id}`, RATE.deckWrite);
      const body = await readJson(req);
      if (Array.isArray(body.cards) && body.cards.length > MAX_CARDS_PER_REQUEST) {
        sendError(res, 400, `Največ ${MAX_CARDS_PER_REQUEST} kartic na zahtevo.`);
        return true;
      }
      const name = cleanText(body.name, MAX_DECK_NAME);
      if (!name) {
        sendError(res, 400, 'Komplet potrebuje ime.');
        return true;
      }
      const cards = (Array.isArray(body.cards) ? body.cards : []).map(cleanCardInput);
      const deck = await createDeck(user.id, {
        id: cleanId(body.id),
        name,
        practised: Number(body.practised) || 0,
        cards,
        color: cleanDeckColor(body.color),
      });
      sendJson(res, 201, { deck });
      return true;
    }

    if (seg.length === 2 && method === 'PATCH') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      const body = await readJson(req);
      if (body.color !== undefined) {
        const color = cleanDeckColor(body.color);
        if (!color) {
          sendError(res, 400, 'Neveljavna barva kompleta.');
          return true;
        }
        const deck = await setDeckColor(user.id, seg[1], color);
        if (!deck) {
          sendError(res, 404, 'Komplet ne obstaja.');
          return true;
        }
        sendJson(res, 200, { deck });
        return true;
      }
      const deck = await renameDeck(user.id, seg[1], cleanText(body.name, MAX_DECK_NAME));
      if (!deck) {
        sendError(res, 404, 'Komplet ne obstaja.');
        return true;
      }
      sendJson(res, 200, { deck });
      return true;
    }

    if (seg.length === 2 && method === 'DELETE') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      if (!await deleteDeck(user.id, seg[1])) {
        sendError(res, 404, 'Komplet ne obstaja.');
        return true;
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (seg.length === 3 && seg[2] === 'restore' && method === 'POST') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      const deck = await restoreDeck(user.id, seg[1]);
      if (!deck) {
        sendError(res, 404, 'Kompleta ni več mogoče obnoviti.');
        return true;
      }
      sendJson(res, 200, { deck });
      return true;
    }

    if (seg.length === 3 && seg[2] === 'cards' && method === 'POST') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      await rateLimit(`deck:write:${user.id}`, RATE.deckWrite);
      const body = await readJson(req);
      if (Array.isArray(body.cards) && body.cards.length > MAX_CARDS_PER_REQUEST) {
        sendError(res, 400, `Največ ${MAX_CARDS_PER_REQUEST} kartic na zahtevo.`);
        return true;
      }
      const cards = (Array.isArray(body.cards) ? body.cards : []).map(cleanCardInput);
      const created = await addCards(user.id, seg[1], cards);
      if (created === null) {
        sendError(res, 404, 'Komplet ne obstaja.');
        return true;
      }
      sendJson(res, 201, { cards: created });
      return true;
    }

    if (seg.length === 3 && seg[2] === 'complete' && method === 'POST') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      const body = await readJson(req);
      const deck = await applyScores(user.id, seg[1], body.scores || {}, body.countPractice !== false);
      if (!deck) {
        sendError(res, 404, 'Komplet ne obstaja.');
        return true;
      }
      sendJson(res, 200, { deck });
      return true;
    }

    if (seg.length === 3 && seg[2] === 'reset' && method === 'POST') {
      if (!user) {
        sendError(res, 401, 'Prijavi se.');
        return true;
      }
      const deck = await resetDeckProgress(user.id, seg[1]);
      if (!deck) {
        sendError(res, 404, 'Komplet ne obstaja.');
        return true;
      }
      sendJson(res, 200, { deck });
      return true;
    }
    return false;
  }

  if (seg[0] !== 'cards') return false;

  if (seg.length === 2 && method === 'PATCH') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const patch = {};
    if (body.front !== undefined) patch.front = cleanText(body.front, MAX_CARD_TEXT);
    if (body.back !== undefined) patch.back = cleanText(body.back, MAX_CARD_TEXT);
    if (body.type !== undefined) {
      if (!isCardType(body.type)) {
        sendError(res, 400, 'Neveljavna vrsta flashcarda.');
        return true;
      }
      patch.type = body.type;
    }
    if (body.score !== undefined) patch.score = body.score;
    if (patch.front !== undefined || patch.back !== undefined || patch.type !== undefined) {
      const existing = await getCard(user.id, seg[1]);
      if (!existing) {
        sendError(res, 404, 'Flashcard ne obstaja.');
        return true;
      }
      let front = patch.front ?? existing.front;
      let back = patch.back ?? existing.back;
      const type = patch.type ?? existing.type ?? 'oneway';
      if (type === 'cloze') {
        ({ front, back } = normalizeCloze(front, back));
        patch.front = front;
        patch.back = back;
      }
      if (type === 'cloze' && (!back || front.split(back).length !== 2)) {
        sendError(
          res,
          400,
          'Odgovor pri kartici »Dopolni« mora biti v stavku natanko enkrat.'
        );
        return true;
      }
    }
    const card = await updateCard(user.id, seg[1], patch);
    if (!card) {
      sendError(res, 404, 'Flashcard ne obstaja.');
      return true;
    }
    sendJson(res, 200, { card });
    return true;
  }

  if (seg.length === 2 && method === 'DELETE') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const ok = await deleteCard(user.id, seg[1]);
    if (!ok) {
      sendError(res, 404, 'Flashcard ne obstaja.');
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg.length === 3 && seg[2] === 'move' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const card = await moveCard(user.id, seg[1], body.deckId);
    if (!card) {
      sendError(res, 404, 'Flashcard ali komplet ne obstaja.');
      return true;
    }
    sendJson(res, 200, { card });
    return true;
  }

  return false;
}
