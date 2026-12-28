import crypto from 'node:crypto';
import { getPool } from '../database/core.js';
import {
  ApiError,
  MIN_PASSWORD_LENGTH,
  RESET_TOKEN_TTL_MS,
  SESSION_TTL_MS,
  TOKEN_START,
  dailyTopUp,
  hashPassword,
  hashPasswordAsync,
  hashToken,
  hoursUntilNextTopUp,
  makeToken,
  normalizeEmail,
  isValidSchoolEmail,
  recordUnsupportedEmail,
  verifyPasswordAsync,
} from './core.js';
import { createSession, getUserWithTokens } from './sessions.js';

export function validatePassword(password) {
  if (typeof password === 'string' && password.length > 4096) {
    throw new ApiError(400, 'Geslo je predolgo.');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      400,
      `Geslo mora imeti vsaj ${MIN_PASSWORD_LENGTH} znakov.`
    );
  }
}

export async function login(email, password) {
  const normalized = normalizeEmail(email);
  if (!isValidSchoolEmail(normalized)) {
    await recordUnsupportedEmail(normalized);
    throw new ApiError(
      400,
      'Ta e-poštni naslov ni iz podprte šole.',
      'school_not_allowed'
    );
  }
  const { rows } = await getPool().query(
    'SELECT id, email, password_hash, password_salt, tokens, tokens_updated_at FROM users WHERE email = $1',
    [normalized]
  );
  if (rows.length === 0 || !await verifyPasswordAsync(password || '', rows[0].password_salt, rows[0].password_hash)) {
    throw new ApiError(401, 'Napačen e-poštni naslov ali geslo.');
  }
  const user = rows[0];
  // Serialize session creation with password changes and resets. The password
  // may have changed while the asynchronous verification was running.
  const client = await getPool().connect();
  let token;
  try {
    await client.query('BEGIN');
    const current = await client.query(
      'SELECT id FROM users WHERE id = $1 AND password_hash = $2 AND password_salt = $3 FOR UPDATE',
      [user.id, user.password_hash, user.password_salt]
    );
    if (!current.rows.length) throw new ApiError(401, 'Napačen e-poštni naslov ali geslo.');
    token = await createSession(user.id, client);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  const topped = await getUserWithTokens(user.id);
  if (!topped) throw new ApiError(401, 'Napačen e-poštni naslov ali geslo.');
  return {
    token,
    user: {
      email: user.email,
      tokens: topped.tokens,
      nextTopUpHours: topped.nextTopUpHours,
    },
  };
}

export async function changePassword(userId, currentPassword, newPassword) {
  validatePassword(newPassword);
  const client = await getPool().connect();
  const token = makeToken();
  const now = Date.now();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT password_hash, password_salt FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    if (rows.length === 0) throw new ApiError(404, 'Račun ne obstaja.');
    if (!await verifyPasswordAsync(currentPassword, rows[0].password_salt, rows[0].password_hash)) {
      throw new ApiError(401, 'Trenutno geslo ni pravilno.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await hashPasswordAsync(newPassword, salt);
    await client.query('UPDATE users SET password_hash = $1, password_salt = $2 WHERE id = $3', [
      hash,
      salt,
      userId,
    ]);
    // Invalidiraj vse prejšnje povezave za ponastavitev gesla, da ne ostanejo
    // aktivne po uspešni spremembi gesla.
    await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await client.query(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(token), userId, now, now + SESSION_TTL_MS]
    );
    await client.query('COMMIT');
    return { token };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Ustvari žeton za ponastavitev gesla in ga vrne (za pošiljanje po e-pošti).
// Če e-poštni naslov ne obstaja, vrne null, da odjemalcu ne razkrijemo obstoja računa.
export async function requestPasswordReset(email) {
  const normalized = normalizeEmail(email);
  const { rows } = await getPool().query(
    'SELECT id, email FROM users WHERE email = $1',
    [normalized]
  );
  if (rows.length === 0) return null;
  const user = rows[0];

  const token = makeToken();
  const now = Date.now();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // Star žeton počiščemo, da je naenkrat veljaven le zadnji.
    await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.id]);
    await client.query(
      'INSERT INTO password_reset_tokens (token_hash, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(token), user.id, now, now + RESET_TOKEN_TTL_MS]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  return { email: user.email, token };
}

// Ponastavi geslo z veljavnim žetonom (enkratna uporaba) in prijavi uporabnika.
export async function resetPassword(token, newPassword) {
  if (typeof token !== 'string' || token.length !== 64) {
    throw new ApiError(400, 'Povezava za ponastavitev je neveljavna. Zahtevaj novo.');
  }
  validatePassword(newPassword);

  const client = await getPool().connect();
  const sessionToken = makeToken();
  const now = Date.now();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT prt.user_id, u.email, u.tokens, u.tokens_updated_at
         FROM password_reset_tokens prt
         JOIN users u ON u.id = prt.user_id
        WHERE prt.token_hash = $1 AND prt.expires_at > $2
        FOR UPDATE OF prt, u`,
      [hashToken(token), now]
    );
    if (rows.length === 0) {
      throw new ApiError(
        410,
        'Povezava za ponastavitev je neveljavna ali je potekla. Zahtevaj novo.'
      );
    }
    const user = rows[0];

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(newPassword, salt);
    await client.query(
      'UPDATE users SET password_hash = $1, password_salt = $2 WHERE id = $3',
      [hash, salt, user.user_id]
    );
    // Prekliči vse obstoječe prijave in invalidiraj vse ostale povezave za
    // ponastavitev gesla, ker je geslo že spremenjeno.
    await client.query('DELETE FROM sessions WHERE user_id = $1', [user.user_id]);
    await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.user_id]);
    await client.query(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(sessionToken), user.user_id, now, now + SESSION_TTL_MS]
    );
    const topped = dailyTopUp(user.tokens, user.tokens_updated_at);
    if (topped.tokens !== Number(user.tokens) || topped.updatedAt !== Number(user.tokens_updated_at)) {
      await client.query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
        topped.tokens,
        topped.updatedAt,
        user.user_id,
      ]);
    }
    await client.query('COMMIT');
    return {
      token: sessionToken,
      user: {
        email: user.email,
        tokens: topped.tokens,
        nextTopUpHours: hoursUntilNextTopUp(topped.updatedAt),
      },
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Izbriše račun in e-poštni naslov doda na črno listo (novega računa ni mogoče ustvariti).
