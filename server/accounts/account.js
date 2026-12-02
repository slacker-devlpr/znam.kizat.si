import { getPool } from '../database/core.js';
import { ApiError, TUTOR_COST, dailyTopUp } from './core.js';

export async function claimInstallPrompt(userId) {
  const { rows } = await getPool().query(
    'UPDATE users SET install_prompt_shown_at = $2 WHERE id = $1 AND install_prompt_shown_at IS NULL RETURNING id',
    [userId, Date.now()]
  );
  return rows.length > 0;
}

export async function deleteAccount(userId) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT email FROM users WHERE id = $1', [userId]);
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      throw new ApiError(404, 'Račun ne obstaja.');
    }
    const email = rows[0].email;
    await client.query(
      'INSERT INTO blacklisted_emails (email, deleted_at) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING',
      [email, Date.now()]
    );
    await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM users WHERE id = $1', [userId]);
    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

// Porabi kredite (vrne novo stanje). Če jih ni dovolj, vrne ApiError 402.
export async function spendTokens(userId, amount) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT tokens, tokens_updated_at FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      throw new ApiError(404, 'Račun ne obstaja.');
    }
    const topped = dailyTopUp(rows[0].tokens, rows[0].tokens_updated_at);
    if (topped.tokens < amount) {
      await client.query('ROLLBACK');
      throw new ApiError(
        402,
        `Nimaš dovolj kreditov (potrebuješ ${amount}, na voljo ${topped.tokens}).`
      );
    }
    const remaining = topped.tokens - amount;
    await client.query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
      remaining,
      topped.updatedAt,
      userId,
    ]);
    await client.query('COMMIT');
    return remaining;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function spendTokensForTutorMessage(userId, chatId, message, editMessageId = null) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const chat = await client.query(
      'SELECT 1 FROM chats WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL FOR UPDATE',
      [chatId, userId]
    );
    if (chat.rows.length === 0) {
      await client.query('COMMIT');
      return null;
    }

    const { rows } = await client.query(
      'SELECT tokens, tokens_updated_at FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (rows.length === 0) throw new ApiError(404, 'Račun ne obstaja.');
    const topped = dailyTopUp(rows[0].tokens, rows[0].tokens_updated_at);
    if (topped.tokens < TUTOR_COST) {
      throw new ApiError(
        402,
        `Nimaš dovolj kreditov (potrebuješ ${TUTOR_COST}, na voljo ${topped.tokens}).`
      );
    }

    let id;
    if (editMessageId) {
      const { rows: editRows } = await client.query(
        `SELECT m.position FROM messages m
          JOIN chats c ON c.id = m.chat_id
         WHERE m.id = $1 AND m.chat_id = $2 AND c.user_id = $3
           AND c.deleted_at IS NULL AND m.role = 'user'
         FOR UPDATE OF m`,
        [editMessageId, chatId, userId]
      );
      if (editRows.length === 0) {
        throw new ApiError(409, 'Sporočila ni mogoče urediti.');
      }

      await client.query('DELETE FROM messages WHERE chat_id = $1 AND position > $2', [
        chatId,
        editRows[0].position,
      ]);
      await client.query(
        `UPDATE messages SET text = $1, image = $2, reasoning = NULL
          WHERE id = $3 AND chat_id = $4`,
        [message.text || '', message.image || null, editMessageId, chatId]
      );
      id = editMessageId;
    }

    const remaining = topped.tokens - TUTOR_COST;
    await client.query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
      remaining,
      topped.updatedAt,
      userId,
    ]);
    if (!editMessageId) {
      const { rows: posRows } = await client.query(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next FROM messages WHERE chat_id = $1',
        [chatId]
      );
      id = message.id || crypto.randomUUID();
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
    }
    await client.query('UPDATE chats SET updated_at = $2 WHERE id = $1', [chatId, Date.now()]);
    await client.query('COMMIT');
    return {
      remaining,
      message: {
        id,
        role: message.role,
        text: message.text || '',
        image: message.image || null,
        reasoning: message.reasoning || null,
      },
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
