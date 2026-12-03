import { sanitizeChatPreview } from '../../shared/chatPreview.js';
import { CHATS_PAGE_SIZE } from '../../shared/chatLimits.js';
import { getPool } from './core.js';

// --- Pogovori (Tutor) — vsak uporabnik ima svoje pogovore in sporočila ---

// Velikost ene strani zgodovine pogovorov. Odjemalec naloži eno stran naenkrat
// in ob drsenju proti dnu zahteva naslednjo.
export { CHATS_PAGE_SIZE };
const CHAT_UNDO_TTL_MS = 60 * 1000;
// The deployed tutor request has a 60-second limit. Allow extra time for
// completion before recovering a placeholder left by a terminated request.
const PENDING_TUTOR_TTL_MS = 120 * 1000;

export async function listChats(userId, { limit = CHATS_PAGE_SIZE, offset = 0 } = {}) {
  const pool = getPool();
  await pool.query('DELETE FROM chats WHERE user_id = $1 AND deleted_at < $2', [
    userId,
    Date.now() - CHAT_UNDO_TTL_MS,
  ]);
  const { rows } = await pool.query(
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
      WHERE c.user_id = $1 AND c.deleted_at IS NULL
      GROUP BY c.id
      ORDER BY c.updated_at DESC, c.id
      LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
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
    `SELECT id, title, created_at, updated_at FROM chats
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  if (rows.length === 0) return null;
  await getPool().query(
    `UPDATE messages SET pending = FALSE, text = $3
      WHERE chat_id = $1 AND role = 'assistant' AND pending = TRUE
        AND created_at < $2`,
    [id, Date.now() - PENDING_TUTOR_TTL_MS, '*Odgovor je bil prekinjen. Poskusi ga ponovno ustvariti.*']
  );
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
    `UPDATE chats SET title = $3
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
      RETURNING id, title, created_at, updated_at`,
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

export async function renameChatIfUnchanged(userId, id, title, expectedTitle) {
  const name = String(title || '').trim().slice(0, 100);
  const pool = getPool();
  const { rows } = await pool.query(
    `UPDATE chats SET title = $3
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL AND title = $4
      RETURNING id, title, created_at, updated_at`,
    [id, userId, name, expectedTitle]
  );
  const row = rows[0];
  if (row) {
    return {
      id: row.id,
      title: row.title,
      createdAt: Number(row.created_at),
      updatedAt: Number(row.updated_at),
    };
  }

  const current = await pool.query(
    `SELECT id, title, created_at, updated_at FROM chats
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  if (current.rows.length === 0) return null;
  return {
    id: current.rows[0].id,
    title: current.rows[0].title,
    createdAt: Number(current.rows[0].created_at),
    updatedAt: Number(current.rows[0].updated_at),
  };
}

export async function deleteChat(userId, id) {
  const { rowCount } = await getPool().query(
    `UPDATE chats SET deleted_at = $3
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId, Date.now()]
  );
  return rowCount > 0;
}

export async function restoreChat(userId, id) {
  const { rowCount } = await getPool().query(
    `UPDATE chats SET deleted_at = NULL
      WHERE id = $1 AND user_id = $2 AND deleted_at >= $3`,
    [id, userId, Date.now() - CHAT_UNDO_TTL_MS]
  );
  return rowCount > 0;
}

export async function listMessages(userId, chatId) {
  const { rows } = await getPool().query(
    `SELECT m.id, m.role, m.text, m.image, m.reasoning,
            m.deck_action, m.deck_action_decision, m.deck_action_applied, m.suggestions,
            m.citations, m.server_tool_calls, m.feedback, m.pending
       FROM messages m JOIN chats c ON c.id = m.chat_id
      WHERE m.chat_id = $1 AND c.user_id = $2
        AND c.deleted_at IS NULL
      ORDER BY m.position, m.id`,
    [chatId, userId]
  );
  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    text: r.text,
    image: r.image,
    reasoning: r.reasoning,
    deckAction: r.deck_action,
    deckActionDecision: r.deck_action_decision,
    deckActionApplied: r.deck_action_applied,
    suggestions: r.suggestions || [],
    citations: r.citations || [],
    serverToolCalls: r.server_tool_calls || null,
    feedback: r.feedback || null,
    pending: r.pending === true,
  }));
}

export async function completeAssistantMessage(userId, chatId, id, message) {
  const { rows } = await getPool().query(
    `UPDATE messages m
        SET text = $4,
            reasoning = $5,
            deck_action = $6::jsonb,
            suggestions = $7::jsonb,
            citations = $8::jsonb,
            server_tool_calls = $9::jsonb,
            pending = FALSE
       FROM chats c
      WHERE m.id = $1 AND m.chat_id = $2 AND c.id = m.chat_id
        AND c.user_id = $3 AND c.deleted_at IS NULL AND m.role = 'assistant'
        AND m.pending = TRUE
      RETURNING m.id, m.role, m.text, m.reasoning, m.deck_action,
                m.suggestions, m.citations, m.server_tool_calls, m.pending`,
    [
      id,
      chatId,
      userId,
      message.text || '',
      message.reasoning || null,
      message.deckAction ? JSON.stringify(message.deckAction) : null,
      Array.isArray(message.suggestions) && message.suggestions.length
        ? JSON.stringify(message.suggestions)
        : null,
      Array.isArray(message.citations) && message.citations.length
        ? JSON.stringify(message.citations)
        : null,
      Array.isArray(message.serverToolCalls) && message.serverToolCalls.length
        ? JSON.stringify(message.serverToolCalls)
        : null,
    ]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    text: row.text,
    reasoning: row.reasoning,
    deckAction: row.deck_action,
    suggestions: row.suggestions || [],
    citations: row.citations || [],
    serverToolCalls: row.server_tool_calls || null,
    pending: false,
  };
}

// feedback: 'like', 'dislike' ali null (odstrani oceno).
export async function recordMessageFeedback(userId, chatId, messageId, feedback) {
  const { rowCount } = await getPool().query(
    `UPDATE messages m
        SET feedback = $4
       FROM chats c
      WHERE c.id = m.chat_id AND m.id = $1 AND m.chat_id = $2 AND c.user_id = $3
        AND c.deleted_at IS NULL AND m.role = 'assistant'`,
    [messageId, chatId, userId, feedback]
  );
  return rowCount > 0 ? { id: messageId, feedback } : null;
}

export async function addMessage(userId, chatId, message) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const owned = await client.query(
      'SELECT 1 FROM chats WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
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
      `INSERT INTO messages (
         id, chat_id, role, text, image, reasoning, deck_action,
         deck_action_decision, deck_action_applied, suggestions, position, created_at,
         citations, server_tool_calls
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NULL, NULL, $8::jsonb, $9, $10, $11::jsonb, $12::jsonb)`,
      [
        id,
        chatId,
        message.role,
        message.text || '',
        message.image || null,
        message.reasoning || null,
        message.deckAction ? JSON.stringify(message.deckAction) : null,
        Array.isArray(message.suggestions) && message.suggestions.length > 0
          ? JSON.stringify(message.suggestions)
          : null,
        posRows[0].next,
        Date.now(),
        Array.isArray(message.citations) && message.citations.length
          ? JSON.stringify(message.citations)
          : null,
        Array.isArray(message.serverToolCalls) && message.serverToolCalls.length
          ? JSON.stringify(message.serverToolCalls)
          : null,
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
      deckAction: message.deckAction || null,
      deckActionDecision: null,
      deckActionApplied: null,
      suggestions: message.suggestions || [],
      citations: message.citations || [],
      serverToolCalls: message.serverToolCalls || null,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function recordDeckActionDecision(userId, chatId, messageId, decision, applied) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT m.id, m.deck_action_decision, m.deck_action_applied
         FROM messages m
         JOIN chats c ON c.id = m.chat_id
        WHERE m.id = $1 AND m.chat_id = $2 AND c.user_id = $3
          AND c.deleted_at IS NULL AND m.role = 'assistant'
          AND m.deck_action IS NOT NULL
        FOR UPDATE OF m`,
      [messageId, chatId, userId]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const current = rows[0];
    if (current.deck_action_decision && current.deck_action_decision !== decision) {
      await client.query('ROLLBACK');
      return null;
    }

    if (!current.deck_action_decision || (applied && !current.deck_action_applied)) {
      await client.query(
        `UPDATE messages
            SET deck_action_decision = $2, deck_action_applied = $3
          WHERE id = $1`,
        [messageId, decision, applied]
      );
      await client.query('UPDATE chats SET updated_at = $2 WHERE id = $1', [
        chatId,
        Date.now(),
      ]);
    }

    await client.query('COMMIT');
    return {
      id: messageId,
      deckActionDecision: decision,
      deckActionApplied: applied || current.deck_action_applied || false,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
