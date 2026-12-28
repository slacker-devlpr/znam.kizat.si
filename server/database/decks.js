import crypto from 'node:crypto';
import { isDeckColor, pickUnusedDeckColor } from '../../shared/deckColors.js';
import { MAX_DECKS_PER_USER, MAX_CARDS_PER_DECK, MAX_CARDS_PER_REQUEST, DECK_UNDO_TTL_MS } from '../../shared/deckLimits.js';
import { ApiError } from '../accounts/core.js';
import { getPool, fetchCards, mapCard, mapDeck, ownedDeck, ownedCard } from './core.js';

function checkCardRequest(cards) {
  if (cards.length > MAX_CARDS_PER_REQUEST) {
    throw new ApiError(400, `Naenkrat lahko dodaš največ ${MAX_CARDS_PER_REQUEST} kartic.`);
  }
}

async function insertCards(client, deckId, cards, start) {
  const created = [];
  for (let offset = 0; offset < cards.length; offset += MAX_CARDS_PER_REQUEST) {
    const batch = cards.slice(offset, offset + MAX_CARDS_PER_REQUEST);
    const params = [];
    const values = batch.map((card, index) => {
      const id = card.id || crypto.randomUUID();
      const type = card.type || 'oneway';
      const score = Math.max(0, Math.min(2, Number(card.score) || 0));
      const n = index * 7;
      params.push(id, deckId, card.front, card.back, type, score, start + offset + index);
      created.push({ id, front: card.front, back: card.back, type, score });
      return `($${n + 1}, $${n + 2}, $${n + 3}, $${n + 4}, $${n + 5}, $${n + 6}, $${n + 7})`;
    });
    await client.query(
      `INSERT INTO cards (id, deck_id, front, back, type, score, position) VALUES ${values.join(', ')}`, params
    );
  }
  return created;
}

async function checkDeckCapacity(client, deckId, additional) {
  const { rows } = await client.query(
    'SELECT COUNT(*)::int AS count, COALESCE(MAX(position), -1) AS last FROM cards WHERE deck_id = $1', [deckId]
  );
  if (rows[0].count + additional > MAX_CARDS_PER_DECK) {
    throw new ApiError(409, `Komplet ima lahko največ ${MAX_CARDS_PER_DECK} kartic.`);
  }
  return rows[0].last + 1;
}

export async function lockDeckSlot(client, userId) {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);
  const { rows } = await client.query(
    'SELECT COUNT(*)::int AS count FROM decks WHERE user_id = $1 AND deleted_at IS NULL',
    [userId]
  );
  if (rows[0].count >= MAX_DECKS_PER_USER) {
    throw new ApiError(409, `Na voljo je največ ${MAX_DECKS_PER_USER} kompletov na uporabnika.`);
  }
}

export async function listDecks(userId) {
  const { rows } = await getPool().query(
    `WITH expired AS (
       DELETE FROM decks WHERE user_id = $1 AND deleted_at <= $2
     )
     SELECT d.id, d.name, d.practised, d.color, d.created_at, d.updated_at,
            c.id AS card_id, c.front, c.back, c.type, c.score
       FROM decks d LEFT JOIN cards c ON c.deck_id = d.id
      WHERE d.user_id = $1 AND d.deleted_at IS NULL
      ORDER BY d.updated_at DESC, d.created_at DESC, d.id, c.position, c.id`,
    [userId, Date.now() - DECK_UNDO_TTL_MS]
  );
  const decks = [];
  for (const row of rows) {
    let deck = decks[decks.length - 1];
    if (!deck || deck.id !== row.id) {
      deck = mapDeck(row, []);
      decks.push(deck);
    }
    if (row.card_id !== null) {
      deck.cards.push(mapCard({ ...row, id: row.card_id }));
    }
  }
  return decks;
}

export async function getDeck(userId, id) {
  const row = await ownedDeck(userId, id);
  if (!row) return null;
  return mapDeck(row, await fetchCards(id));
}

export async function createDeck(userId, { id, name, practised = 0, cards = [], color }) {
  checkCardRequest(cards);
  const p = getPool();
  const client = await p.connect();
  const deckId = id || crypto.randomUUID();
  const safePractised = Math.max(0, Math.floor(Number(practised) || 0));
  let deckColor = isDeckColor(color) ? color : null;
  const now = Date.now();
  try {
    await client.query('BEGIN');
    await lockDeckSlot(client, userId);
    if (!deckColor) {
      const used = await client.query(
        'SELECT DISTINCT color FROM decks WHERE user_id = $1 AND deleted_at IS NULL',
        [userId]
      );
      deckColor = pickUnusedDeckColor(used.rows.map((r) => r.color));
    }
    await client.query(
      'INSERT INTO decks (id, user_id, name, practised, color, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $6)',
      [deckId, userId, name, safePractised, deckColor, now]
    );
    await insertCards(client, deckId, cards, 0);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(userId, deckId);
}

export async function renameDeck(userId, id, name) {
  const { rows } = await getPool().query(
    'UPDATE decks SET name = $3, updated_at = $4 WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL RETURNING id, name, practised, color, created_at, updated_at',
    [id, userId, name, Date.now()]
  );
  if (rows.length === 0) return null;
  return mapDeck(rows[0], await fetchCards(id));
}

export async function setDeckColor(userId, id, color) {
  const { rows } = await getPool().query(
    'UPDATE decks SET color = $3, updated_at = $4 WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL RETURNING id, name, practised, color, created_at, updated_at',
    [id, userId, color, Date.now()]
  );
  if (rows.length === 0) return null;
  return mapDeck(rows[0], await fetchCards(id));
}

export async function deleteDeck(userId, id) {
  const { rowCount } = await getPool().query(
    'UPDATE decks SET deleted_at = $3 WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
    [id, userId, Date.now()]
  );
  return rowCount > 0;
}

export async function restoreDeck(userId, id) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await lockDeckSlot(client, userId);
    const now = Date.now();
    const restored = await client.query(
      `UPDATE decks SET deleted_at = NULL, updated_at = $3
        WHERE id = $1 AND user_id = $2 AND deleted_at > $4`,
      [id, userId, now, now - DECK_UNDO_TTL_MS]
    );
    if (!restored.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return getDeck(userId, id);
}

export async function addCards(userId, deckId, cards) {
  checkCardRequest(cards);
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const position = await checkDeckCapacity(client, deckId, cards.length);
    const created = await insertCards(client, deckId, cards, position);
    await client.query('UPDATE decks SET updated_at = $2 WHERE id = $1', [deckId, Date.now()]);
    await client.query('COMMIT');
    return created;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getCard(userId, id) {
  const row = await ownedCard(userId, id);
  if (!row) return null;
  return {
    id: row.id,
    front: row.front,
    back: row.back,
    type: row.type || 'oneway',
    score: row.score,
  };
}

export async function updateCard(userId, id, patch) {
  const owned = await ownedCard(userId, id);
  if (!owned) return null;
  const sets = [];
  const values = [];
  let i = 1;
  if (patch.front !== undefined) {
    sets.push(`front = $${i++}`);
    values.push(patch.front);
  }
  if (patch.back !== undefined) {
    sets.push(`back = $${i++}`);
    values.push(patch.back);
  }
  if (patch.type !== undefined) {
    sets.push(`type = $${i++}`);
    values.push(patch.type);
  }
  if (patch.score !== undefined) {
    sets.push(`score = $${i++}`);
    values.push(Math.max(0, Math.min(2, Number(patch.score) || 0)));
  }
  if (sets.length === 0) return getCard(userId, id);
  values.push(id);
  const { rows } = await getPool().query(
    `UPDATE cards SET ${sets.join(', ')} WHERE id = $${i} RETURNING id, front, back, type, score`,
    values
  );
  if (rows.length) {
    await getPool().query('UPDATE decks SET updated_at = $2 WHERE id = $1', [
      owned.deck_id,
      Date.now(),
    ]);
  }
  return rows.length ? rows[0] : null;
}

export async function deleteCard(userId, id) {
  const owned = await ownedCard(userId, id);
  if (!owned) return false;
  await getPool().query('DELETE FROM cards WHERE id = $1', [id]);
  await getPool().query('UPDATE decks SET updated_at = $2 WHERE id = $1', [
    owned.deck_id,
    Date.now(),
  ]);
  return true;
}

export async function moveCard(userId, id, toDeckId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      `SELECT c.deck_id FROM cards c JOIN decks d ON d.id = c.deck_id
        WHERE c.id = $1 AND d.user_id = $2`,
      [id, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const target = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE',
      [toDeckId, userId]
    );
    if (target.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const position = await checkDeckCapacity(client, toDeckId, owned.rows[0].deck_id === toDeckId ? 0 : 1);
    const { rows } = await client.query(
      'UPDATE cards SET deck_id = $2, position = $3 WHERE id = $1 RETURNING id, front, back, type, score',
      [id, toDeckId, position]
    );
    const now = Date.now();
    await client.query('UPDATE decks SET updated_at = $2 WHERE id IN ($1, $3)', [
      owned.rows[0].deck_id,
      now,
      toDeckId,
    ]);
    await client.query('COMMIT');
    return rows.length ? rows[0] : null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function applyScores(userId, deckId, scores, countPractice = true) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    for (const [cardId, score] of Object.entries(scores || {})) {
      const clamped = Math.max(0, Math.min(2, Number(score) || 0));
      await client.query(
        'UPDATE cards SET score = $2 WHERE id = $1 AND deck_id = $3',
        [cardId, clamped, deckId]
      );
    }
    await client.query('UPDATE decks SET practised = practised + $3, updated_at = $2 WHERE id = $1', [
      deckId,
      Date.now(),
      countPractice ? 1 : 0,
    ]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(userId, deckId);
}

// Ponastavi napredek vseh flashcardov v kompletu (score → 0).
export async function resetDeckProgress(userId, deckId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query('UPDATE cards SET score = 0 WHERE deck_id = $1', [deckId]);
    await client.query('UPDATE decks SET updated_at = $2 WHERE id = $1', [deckId, Date.now()]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(userId, deckId);
}
