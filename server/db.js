// Podatkovna plast: PostgreSQL (pg) za komplete, flashcarde in pogovore.
import { sanitizeChatPreview } from '../shared/chatPreview.js';
import crypto from 'node:crypto';
import pg from 'pg';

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
      // Gostovane baze (Neon/Supabase/Vercel) zahtevajo SSL s preverjenim
      // certifikatom; lokalna baza pa običajno ne.
      ssl: isLocalUrl(url) ? false : { rejectUnauthorized: true },
    });
  }
  return pool;
}

let readyPromise = null;

export function initDb() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const p = getPool();

      // Uporabniki morajo obstajati pred tabelami, ki se nanje sklicujejo.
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
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
          token_hash TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at BIGINT NOT NULL,
          expires_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS decks (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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
          type TEXT NOT NULL DEFAULT 'oneway',
          score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 3),
          position INTEGER NOT NULL DEFAULT 0
        )
      `);
      await p.query(
        "ALTER TABLE cards ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'oneway'"
      );
      await p.query(`
        CREATE TABLE IF NOT EXISTS chats (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
          role TEXT NOT NULL,
          text TEXT NOT NULL DEFAULT '',
          image TEXT,
          reasoning TEXT,
          position INTEGER NOT NULL DEFAULT 0,
          created_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS verification_codes (
          email TEXT PRIMARY KEY,
          code TEXT NOT NULL,
          expires_at BIGINT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          verified BOOLEAN NOT NULL DEFAULT FALSE,
          created_at BIGINT NOT NULL,
          send_count INTEGER NOT NULL DEFAULT 1
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS blacklisted_emails (
          email TEXT PRIMARY KEY,
          deleted_at BIGINT NOT NULL
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS rate_limits (
          key TEXT PRIMARY KEY,
          window_start BIGINT NOT NULL,
          count INTEGER NOT NULL DEFAULT 0
        )
      `);
      await p.query(`
        CREATE TABLE IF NOT EXISTS share_requests (
          id TEXT PRIMARY KEY,
          deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
          from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          status TEXT NOT NULL DEFAULT 'pending',
          created_at BIGINT NOT NULL
        )
      `);

      await p.query('CREATE INDEX IF NOT EXISTS idx_decks_user ON decks(user_id)');
      await p.query('CREATE INDEX IF NOT EXISTS idx_cards_deck ON cards(deck_id)');
      await p.query('CREATE INDEX IF NOT EXISTS idx_chats_user ON chats(user_id)');
      await p.query('CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(chat_id)');
      await p.query('CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)');
      await p.query('CREATE INDEX IF NOT EXISTS idx_share_requests_to ON share_requests(to_user_id)');

      // Za obstoječe baze: doda stolpec send_count, če še ne obstaja.
      await p.query(
        'ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS send_count INTEGER NOT NULL DEFAULT 1'
      );
      await p.query(
        'ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS registration_token_hash TEXT'
      );
      await p.query(
        'ALTER TABLE verification_codes ADD COLUMN IF NOT EXISTS registration_token_expires_at BIGINT'
      );
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise;
}

async function fetchCards(deckId) {
  const { rows } = await getPool().query(
    'SELECT id, front, back, type, score FROM cards WHERE deck_id = $1 ORDER BY position, id',
    [deckId]
  );
  return rows.map((r) => ({
    id: r.id,
    front: r.front,
    back: r.back,
    type: r.type || 'oneway',
    score: r.score,
  }));
}

function mapDeck(row, cards) {
  return { id: row.id, name: row.name, practised: row.practised, cards };
}

// Komplet pripada uporabniku; sicer vrne null (prepreči dostop do tujih podatkov).
async function ownedDeck(userId, deckId) {
  const { rows } = await getPool().query(
    'SELECT id, name, practised FROM decks WHERE id = $1 AND user_id = $2',
    [deckId, userId]
  );
  return rows.length ? rows[0] : null;
}

// Flashcard pripada uporabniku prek njegovega kompleta.
async function ownedCard(userId, cardId) {
  const { rows } = await getPool().query(
    `SELECT c.id, c.deck_id, c.front, c.back, c.type, c.score
       FROM cards c JOIN decks d ON d.id = c.deck_id
      WHERE c.id = $1 AND d.user_id = $2`,
    [cardId, userId]
  );
  return rows.length ? rows[0] : null;
}

export async function listDecks(userId) {
  const { rows } = await getPool().query(
    'SELECT id, name, practised FROM decks WHERE user_id = $1 ORDER BY created_at, id',
    [userId]
  );
  const decks = [];
  for (const row of rows) {
    decks.push(mapDeck(row, await fetchCards(row.id)));
  }
  return decks;
}

export async function getDeck(userId, id) {
  const row = await ownedDeck(userId, id);
  if (!row) return null;
  return mapDeck(row, await fetchCards(id));
}

export async function createDeck(userId, { id, name, practised = 0, cards = [] }) {
  const p = getPool();
  const client = await p.connect();
  const deckId = id || crypto.randomUUID();
  const safePractised = Math.max(0, Math.floor(Number(practised) || 0));
  try {
    await client.query('BEGIN');
    await client.query(
      'INSERT INTO decks (id, user_id, name, practised, created_at) VALUES ($1, $2, $3, $4, $5)',
      [deckId, userId, name, safePractised, Date.now()]
    );
    let position = 0;
    for (const card of cards) {
      const cardId = card.id || crypto.randomUUID();
      const score = Math.max(0, Math.min(3, Number(card.score) || 0));
      await client.query(
        'INSERT INTO cards (id, deck_id, front, back, type, score, position) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [cardId, deckId, card.front, card.back, card.type || 'oneway', score, position++]
      );
    }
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
    'UPDATE decks SET name = $3 WHERE id = $1 AND user_id = $2 RETURNING id, name, practised',
    [id, userId, name]
  );
  if (rows.length === 0) return null;
  return mapDeck(rows[0], await fetchCards(id));
}

export async function deleteDeck(userId, id) {
  const { rowCount } = await getPool().query(
    'DELETE FROM decks WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return rowCount > 0;
}

export async function addCards(userId, deckId, cards) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: posRows } = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM cards WHERE deck_id = $1',
      [deckId]
    );
    let position = posRows[0].next;
    const created = [];
    for (const card of cards) {
      const cardId = card.id || crypto.randomUUID();
      const score = Math.max(0, Math.min(3, Number(card.score) || 0));
      await client.query(
        'INSERT INTO cards (id, deck_id, front, back, type, score, position) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [cardId, deckId, card.front, card.back, card.type || 'oneway', score, position++]
      );
      created.push({
        id: cardId,
        front: card.front,
        back: card.back,
        type: card.type || 'oneway',
        score,
      });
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
    values.push(Math.max(0, Math.min(3, Number(patch.score) || 0)));
  }
  if (sets.length === 0) return getCard(userId, id);
  values.push(id);
  const { rows } = await getPool().query(
    `UPDATE cards SET ${sets.join(', ')} WHERE id = $${i} RETURNING id, front, back, type, score`,
    values
  );
  return rows.length ? rows[0] : null;
}

export async function deleteCard(userId, id) {
  const owned = await ownedCard(userId, id);
  if (!owned) return false;
  await getPool().query('DELETE FROM cards WHERE id = $1', [id]);
  return true;
}

export async function moveCard(userId, id, toDeckId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      `SELECT 1 FROM cards c JOIN decks d ON d.id = c.deck_id
        WHERE c.id = $1 AND d.user_id = $2`,
      [id, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const target = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2',
      [toDeckId, userId]
    );
    if (target.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: posRows } = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM cards WHERE deck_id = $1',
      [toDeckId]
    );
    const { rows } = await client.query(
      'UPDATE cards SET deck_id = $2, position = $3 WHERE id = $1 RETURNING id, front, back, type, score',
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

export async function applyScores(userId, deckId, scores) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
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
  return getDeck(userId, deckId);
}

// Ponastavi napredek vseh flashcardov v kompletu (score → 0).
export async function resetDeckProgress(userId, deckId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM decks WHERE id = $1 AND user_id = $2',
      [deckId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    await client.query('UPDATE cards SET score = 0 WHERE deck_id = $1', [deckId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return getDeck(userId, deckId);
}

// --- Deljenje kompletov s sošolci ---

// Ustvari zahtevo za deljenje kompleta. Vrne null, če komplet ne obstaja
// ali ne pripada pošiljatelju; `already` označuje obstoječo nerešeno zahtevo.
export async function createShareRequest(fromUserId, deckId, toUserId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT id FROM decks WHERE id = $1 AND user_id = $2',
      [deckId, fromUserId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const existing = await client.query(
      `SELECT id FROM share_requests
        WHERE deck_id = $1 AND to_user_id = $2 AND status = 'pending'`,
      [deckId, toUserId]
    );
    if (existing.rows.length > 0) {
      await client.query('COMMIT');
      return { already: true, request: { id: existing.rows[0].id } };
    }
    const id = crypto.randomUUID();
    await client.query(
      `INSERT INTO share_requests (id, deck_id, from_user_id, to_user_id, status, created_at)
       VALUES ($1, $2, $3, $4, 'pending', $5)`,
      [id, deckId, fromUserId, toUserId, Date.now()]
    );
    await client.query('COMMIT');
    return { already: false, request: { id } };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Nerešene zahteve za prejemnika (s podatki za prikaz v pojavnem oknu).
export async function listPendingShares(toUserId) {
  const { rows } = await getPool().query(
    `SELECT r.id, r.deck_id, r.created_at, d.name AS deck_name, u.email AS from_email
       FROM share_requests r
       JOIN decks d ON d.id = r.deck_id
       JOIN users u ON u.id = r.from_user_id
      WHERE r.to_user_id = $1 AND r.status = 'pending'
      ORDER BY r.created_at, r.id`,
    [toUserId]
  );
  return rows.map((r) => ({
    id: r.id,
    deckId: r.deck_id,
    deckName: r.deck_name,
    fromEmail: r.from_email,
    createdAt: Number(r.created_at),
  }));
}

// Reši zahtevo (sprejmi ali zavrni). Ob sprejetju komplet prekopira k prejemniku.
export async function resolveShareRequest(requestId, toUserId, accept) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const req = await client.query(
      `SELECT id, deck_id, from_user_id, status
         FROM share_requests WHERE id = $1 AND to_user_id = $2 FOR UPDATE`,
      [requestId, toUserId]
    );
    if (req.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const r = req.rows[0];
    if (r.status !== 'pending') {
      await client.query('COMMIT');
      return { status: 'already' };
    }
    if (!accept) {
      await client.query(`UPDATE share_requests SET status = 'declined' WHERE id = $1`, [requestId]);
      await client.query('COMMIT');
      return { status: 'declined' };
    }

    const src = await client.query('SELECT id, name FROM decks WHERE id = $1', [r.deck_id]);
    if (src.rows.length === 0) {
      await client.query(`UPDATE share_requests SET status = 'declined' WHERE id = $1`, [requestId]);
      await client.query('COMMIT');
      return { status: 'gone' };
    }
    const cards = await client.query(
      'SELECT front, back, type FROM cards WHERE deck_id = $1 ORDER BY position, id',
      [r.deck_id]
    );
    const newDeckId = crypto.randomUUID();
    await client.query(
      'INSERT INTO decks (id, user_id, name, practised, created_at) VALUES ($1, $2, $3, 0, $4)',
      [newDeckId, toUserId, src.rows[0].name, Date.now()]
    );
    let position = 0;
    for (const c of cards.rows) {
      await client.query(
        'INSERT INTO cards (id, deck_id, front, back, type, score, position) VALUES ($1, $2, $3, $4, $5, 0, $6)',
        [crypto.randomUUID(), newDeckId, c.front, c.back, c.type || 'oneway', position++]
      );
    }
    await client.query(`UPDATE share_requests SET status = 'accepted' WHERE id = $1`, [requestId]);
    await client.query('COMMIT');
    return { status: 'accepted', deck: { id: newDeckId, name: src.rows[0].name } };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// --- Pogovori (Tutor) — vsak uporabnik ima svoje pogovore in sporočila ---

export async function listChats(userId) {
  const { rows } = await getPool().query(
    `SELECT c.id, c.title, c.created_at, c.updated_at,
            COUNT(m.id)::int AS message_count,
            (SELECT mm.text FROM messages mm
              WHERE mm.chat_id = c.id AND NULLIF(BTRIM(mm.text), '') IS NOT NULL
              ORDER BY mm.position DESC, mm.id DESC LIMIT 1) AS last_text,
            (SELECT mm.image FROM messages mm
              WHERE mm.chat_id = c.id AND mm.image IS NOT NULL
              ORDER BY mm.position DESC, mm.id DESC LIMIT 1) AS last_image
       FROM chats c
       LEFT JOIN messages m ON m.chat_id = c.id
      WHERE c.user_id = $1
      GROUP BY c.id
      ORDER BY c.updated_at DESC, c.id`,
    [userId]
  );
  return rows.map((r) => {
    const lastText = sanitizeChatPreview(r.last_text);
    return {
      id: r.id,
      title: r.title,
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      messageCount: r.message_count,
      preview: lastText ? lastText.slice(0, 160) : r.last_image ? 'Slika' : '',
    };
  });
}

export async function getChat(userId, id) {
  const { rows } = await getPool().query(
    'SELECT id, title, created_at, updated_at FROM chats WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  if (rows.length === 0) return null;
  const messages = await listMessages(userId, id);
  return {
    id: rows[0].id,
    title: rows[0].title,
    createdAt: Number(rows[0].created_at),
    updatedAt: Number(rows[0].updated_at),
    messages,
  };
}

export async function createChat(userId, { id, title }) {
  const chatId = id || crypto.randomUUID();
  const name = String(title || 'Nov pogovor').trim().slice(0, 100) || 'Nov pogovor';
  const now = Date.now();
  await getPool().query(
    'INSERT INTO chats (id, user_id, title, created_at, updated_at) VALUES ($1, $2, $3, $4, $4)',
    [chatId, userId, name, now]
  );
  return { id: chatId, title: name, createdAt: now, updatedAt: now, messageCount: 0 };
}

export async function renameChat(userId, id, title) {
  const name = String(title || '').trim().slice(0, 100);
  const { rows } = await getPool().query(
    'UPDATE chats SET title = $3 WHERE id = $1 AND user_id = $2 RETURNING id, title, created_at, updated_at',
    [id, userId, name]
  );
  if (rows.length === 0) return null;
  return {
    id: rows[0].id,
    title: rows[0].title,
    createdAt: Number(rows[0].created_at),
    updatedAt: Number(rows[0].updated_at),
  };
}

export async function deleteChat(userId, id) {
  const { rowCount } = await getPool().query(
    'DELETE FROM chats WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return rowCount > 0;
}

export async function listMessages(userId, chatId) {
  const { rows } = await getPool().query(
    `SELECT m.id, m.role, m.text, m.image, m.reasoning
       FROM messages m JOIN chats c ON c.id = m.chat_id
      WHERE m.chat_id = $1 AND c.user_id = $2
      ORDER BY m.position, m.id`,
    [chatId, userId]
  );
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    text: r.text,
    image: r.image,
    reasoning: r.reasoning,
  }));
}

export async function addMessage(userId, chatId, message) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM chats WHERE id = $1 AND user_id = $2',
      [chatId, userId]
    );
    if (owned.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const { rows: posRows } = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM messages WHERE chat_id = $1',
      [chatId]
    );
    const id = message.id || crypto.randomUUID();
    await client.query(
      `INSERT INTO messages (id, chat_id, role, text, image, reasoning, position, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        chatId,
        message.role,
        message.text || '',
        message.image || null,
        message.reasoning || null,
        posRows[0].next,
        Date.now(),
      ]
    );
    await client.query('UPDATE chats SET updated_at = $2 WHERE id = $1', [chatId, Date.now()]);
    await client.query('COMMIT');
    return {
      id,
      role: message.role,
      text: message.text || '',
      image: message.image || null,
      reasoning: message.reasoning || null,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
