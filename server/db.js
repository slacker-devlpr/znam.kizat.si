// Podatkovna plast: PostgreSQL (pg) za komplete in flashcarde.
import pg from 'pg';
import { seedDecks } from './seed.js';

const { Pool } = pg;

let pool = null;

function isLocalUrl(url) {
  return /localhost|127\.0\.0\.1|\.local\b/i.test(url);
}

export function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || '';
    if (!url) {
      throw new Error('Manjka DATABASE_URL. Dodaj ga v datoteko .env.');
    }
    pool = new Pool({
      connectionString: url,
      // Gostovane baze (Neon/Supabase/Vercel) zahtevajo SSL, lokalna pa običajno ne.
      ssl: isLocalUrl(url) ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

let readyPromise = null;

export function initDb() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const p = getPool();
      await p.query(`
        CREATE TABLE IF NOT EXISTS decks (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          practised INTEGER NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS cards (
          id TEXT PRIMARY KEY,
          deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
          front TEXT NOT NULL,
          back TEXT NOT NULL,
          score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 3),
          position INTEGER NOT NULL DEFAULT 0
        )
      `);

      // Uporabniki, prijave, potrditvene kode in blokirani e-poštni naslovi.
      await p.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          tokens INTEGER NOT NULL DEFAULT 40,
          tokens_updated_at BIGINT NOT NULL,
          created_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS sessions (
          token TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at BIGINT NOT NULL,
          expires_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS blacklisted_emails (
          email TEXT PRIMARY KEY,
          deleted_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS verification_codes (
          email TEXT PRIMARY KEY,
          code TEXT NOT NULL,
          expires_at BIGINT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          verified BOOLEAN NOT NULL DEFAULT FALSE,
          created_at BIGINT NOT NULL
        )
      `);

      const { rows } = await p.query('SELECT COUNT(*)::int AS n FROM decks');
      if (rows[0].n === 0) {
        const client = await p.connect();
        try {
          await client.query('BEGIN');
          let createdAt = 1;
          for (const deck of seedDecks) {
            await client.query(
              'INSERT INTO decks (id, name, practised, created_at) VALUES ($1, $2, $3, $4)',
              [deck.id, deck.name, deck.practised, createdAt++]
            );
            let position = 0;
            for (const card of deck.cards) {
              await client.query(
                'INSERT INTO cards (id, deck_id, front, back, score, position) VALUES ($1, $2, $3, $4, $5, $6)',
                [card.id, deck.id, card.front, card.back, card.score ?? 0, position++]
              );
            }
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      }
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function fetchCards(deckId) {
  const { rows } = await getPool().query(
    'SELECT id, front, back, score FROM cards WHERE deck_id = $1 ORDER BY position, id',
    [deckId]
  );
  return rows.map((r) => ({ id: r.id, front: r.front, back: r.back, score: r.score }));
}

function mapDeck(row, cards) {
  return { id: row.id, name: row.name, practised: row.practised, cards };
}

export async function listDecks() {
  const { rows } = await getPool().query(
    'SELECT id, name, practised FROM decks ORDER BY created_at, id'
  );
  const decks = [];
  for (const row of rows) {
    decks.push(mapDeck(row, await fetchCards(row.id)));
  }
  return decks;
}

export async function getDeck(id) {
  const { rows } = await getPool().query(
    'SELECT id, name, practised FROM decks WHERE id = $1',
    [id]
  );
  if (rows.length === 0) return null;
  return mapDeck(rows[0], await fetchCards(id));
}

export async function createDeck({ id, name, practised = 0, cards = [] }) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO decks (id, name, practised, created_at) VALUES ($1, $2, $3, $4)',
      [id, name, practised, Date.now()]
    );
    let position = 0;
    for (const card of cards) {
      await client.query(
        'INSERT INTO cards (id, deck_id, front, back, score, position) VALUES ($1, $2, $3, $4, $5, $6)',
        [card.id, id, card.front, card.back, card.score ?? 0, position++]
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(id);
}

export async function renameDeck(id, name) {
  const { rows } = await getPool().query(
    'UPDATE decks SET name = $2 WHERE id = $1 RETURNING id, name, practised',
    [id, name]
  );
  if (rows.length === 0) return null;
  return mapDeck(rows[0], await fetchCards(id));
}

export async function deleteDeck(id) {
  await getPool().query('DELETE FROM decks WHERE id = $1', [id]);
  return true;
}

export async function addCards(deckId, cards) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const { rows: posRows } = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM cards WHERE deck_id = $1',
      [deckId]
    );
    let position = posRows[0].next;
    const created = [];
    for (const card of cards) {
      const score = card.score ?? 0;
      await client.query(
        'INSERT INTO cards (id, deck_id, front, back, score, position) VALUES ($1, $2, $3, $4, $5, $6)',
        [card.id, deckId, card.front, card.back, score, position++]
      );
      created.push({ id: card.id, front: card.front, back: card.back, score });
    }
    await client.query('COMMIT');
    return created;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function getCard(id) {
  const { rows } = await getPool().query(
    'SELECT id, front, back, score FROM cards WHERE id = $1',
    [id]
  );
  return rows.length ? rows[0] : null;
}

export async function updateCard(id, patch) {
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
  if (patch.score !== undefined) {
    sets.push(`score = $${i++}`);
    values.push(Math.max(0, Math.min(3, Number(patch.score) || 0)));
  }
  if (sets.length === 0) return getCard(id);
  values.push(id);
  const { rows } = await getPool().query(
    `UPDATE cards SET ${sets.join(', ')} WHERE id = $${i} RETURNING id, front, back, score`,
    values
  );
  return rows.length ? rows[0] : null;
}

export async function deleteCard(id) {
  await getPool().query('DELETE FROM cards WHERE id = $1', [id]);
  return true;
}

export async function moveCard(id, toDeckId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const { rows: posRows } = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM cards WHERE deck_id = $1',
      [toDeckId]
    );
    const { rows } = await client.query(
      'UPDATE cards SET deck_id = $2, position = $3 WHERE id = $1 RETURNING id, front, back, score',
      [id, toDeckId, posRows[0].next]
    );
    await client.query('COMMIT');
    return rows.length ? rows[0] : null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function applyScores(deckId, scores) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    for (const [cardId, score] of Object.entries(scores || {})) {
      const clamped = Math.max(0, Math.min(3, Number(score) || 0));
      await client.query(
        'UPDATE cards SET score = $2 WHERE id = $1 AND deck_id = $3',
        [cardId, clamped, deckId]
      );
    }
    await client.query('UPDATE decks SET practised = practised + 1 WHERE id = $1', [deckId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(deckId);
}

