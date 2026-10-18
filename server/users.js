// Uporabniki, prijave, potrditvene kode in AI krediti.
import crypto from 'node:crypto';
import { getPool } from './db.js';

// Omejitve sistema kreditov (usklajeno z besedilom v nastavitvah).
export const TOKEN_START = 40;
export const TOKEN_CAP = 40;
export const TOKEN_DAILY = 6;
export const TUTOR_COST = 1;
export const EXTRACT_COST = 2;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000; // 10 minut
const MAX_CODE_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 20 * 1000; // 20 sekund med ponovnimi pošiljanji
const MAX_RESENDS = 2; // največ 2 ponovni pošiljanji (skupaj 3 kode)
const SESSION_TTL_MS = 14 * DAY_MS; // kratkoživa seja (14 dni)
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minut za povezavo za ponastavitev
const MIN_PASSWORD_LENGTH = 8;
// Privzeta dovoljena domena, če ALLOWED_EMAIL_DOMAINS ni nastavljena.
const DEFAULT_ALLOWED_EMAIL_DOMAINS = '@gimb.org';

// Napaka s statusno kodo, ki jo usmerjevalnik vrne uporabniku.
export class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// Seznam dovoljenih e-poštnih domen za ustvarjanje računa. Bere se iz okoljske
// spremenljivke ALLOWED_EMAIL_DOMAINS (ena domena ali seznam, ločen z vejico).
export function getAllowedEmailDomains() {
  const raw = process.env.ALLOWED_EMAIL_DOMAINS || DEFAULT_ALLOWED_EMAIL_DOMAINS;
  return raw
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean)
    .map((d) => (d.startsWith('@') ? d : `@${d}`));
}

export function isValidSchoolEmail(email) {
  const normalized = normalizeEmail(email);
  return getAllowedEmailDomains().some((domain) => normalized.endsWith(domain));
}

// scrypt je pomnilniško zahtevna KDF, ki jo priporoča OWASP (enak varnostni
// razred kot argon2/bcrypt). Uporablja naključno sol in 64-bajtni izhod,
// primerjava pa poteka s timingSafeEqual.
function hashPassword(password, salt) {
  return crypto
    .scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 })
    .toString('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function makeCode() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}

function makeToken() {
  return crypto.randomBytes(32).toString('hex');
}

// V bazo shranimo samo zgoščeno vrednost žetona (SHA-256), da ob morebitnem
// uhajanju baze napadalec ne dobi uporabnih sejnih žetonov.
function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// Dnevno polnjenje: za vsak pretekel polni dan prištej 6 kreditov, največ do 40.
// Sidro (updatedAt) premaknemo samo za cele dneve, da ostane preostanek dneva ohranjen.
function dailyTopUp(tokens, updatedAt) {
  const now = Date.now();
  const anchor = Number(updatedAt || now);
  const elapsedDays = Math.floor((now - anchor) / DAY_MS);
  if (elapsedDays <= 0) return { tokens: Number(tokens), updatedAt: anchor };
  return {
    tokens: Math.min(TOKEN_CAP, Number(tokens) + elapsedDays * TOKEN_DAILY),
    updatedAt: anchor + elapsedDays * DAY_MS,
  };
}

// V koliko urah bo prišlo naslednje dnevno polnjenje (+6 kreditov).
function hoursUntilNextTopUp(updatedAt) {
  const now = Date.now();
  const anchor = Number(updatedAt || now);
  const elapsedDays = Math.floor((now - anchor) / DAY_MS);
  const next = anchor + (elapsedDays + 1) * DAY_MS;
  return Math.max(0, Math.ceil((next - now) / HOUR_MS));
}

// Ustvari novo prijavo in vrne žeton.
export async function createSession(userId) {
  const token = makeToken();
  const now = Date.now();
  await getPool().query(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
    [hashToken(token), userId, now, now + SESSION_TTL_MS]
  );
  return token;
}

export async function deleteSession(token) {
  await getPool().query('DELETE FROM sessions WHERE token = $1', [hashToken(token)]);
}

// Omejevalnik pogostosti zahtev (rate limiting). Vezan je na bazo, da deluje
// tudi v okolju Vercel (serverless), kjer proces nima trajnega pomnilnika.
export async function rateLimit(key, { windowMs, max }) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const { rows } = await getPool().query(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, $2, 1)
     ON CONFLICT (key) DO UPDATE SET
       window_start = CASE WHEN rate_limits.window_start <= $3 THEN $2 ELSE rate_limits.window_start END,
       count = CASE WHEN rate_limits.window_start <= $3 THEN 1 ELSE rate_limits.count + 1 END
     RETURNING count`,
    [key, now, cutoff]
  );
  if (Number(rows[0].count) > max) {
    throw new ApiError(429, 'Preveč zahtev. Poskusi znova čez nekaj časa.');
  }
  // Občasno počistimo pretekle vnose, da tabela ne raste neomejeno.
  if (Math.random() < 0.02) {
    await getPool().query('DELETE FROM rate_limits WHERE window_start <= $1', [cutoff]).catch(() => {});
  }
}

export async function getUserByToken(token) {
  if (!token) return null;
  const { rows } = await getPool().query(
    `SELECT u.id, u.email, u.tokens, u.tokens_updated_at, u.created_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = $1 AND s.expires_at > $2`,
    [hashToken(token), Date.now()]
  );
  return rows.length ? rows[0] : null;
}

// Poišči uporabnika po e-poštnem naslovu (za deljenje kompletov).
export async function getUserByEmail(email) {
  const normalized = normalizeEmail(email);
  const { rows } = await getPool().query(
    'SELECT id, email FROM users WHERE email = $1',
    [normalized]
  );
  return rows.length ? rows[0] : null;
}

// Uporabnik s svežim stanjem kreditov (dnevno polnjenje se tudi shrani).
export async function getUserWithTokens(userId) {
  const p = getPool();
  const { rows } = await p.query(
    'SELECT id, email, tokens, tokens_updated_at, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (rows.length === 0) return null;
  const user = rows[0];
  const topped = dailyTopUp(user.tokens, user.tokens_updated_at);
  if (topped.tokens !== user.tokens || topped.updatedAt !== user.tokens_updated_at) {
    await p.query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
      topped.tokens,
      topped.updatedAt,
      userId,
    ]);
  }
  return {
    id: user.id,
    email: user.email,
    tokens: topped.tokens,
    nextTopUpHours: hoursUntilNextTopUp(topped.updatedAt),
    createdAt: user.created_at,
  };
}

// Preveri, ali je e-poštni naslov na voljo za nov račun.
export async function ensureEmailAvailable(email) {
  const normalized = normalizeEmail(email);
  if (!isValidSchoolEmail(normalized)) {
    throw new ApiError(
      400,
      'Ta e-poštni naslov ni iz podprte šole.',
      'school_not_allowed'
    );
  }
  const black = await getPool().query(
    'SELECT 1 FROM blacklisted_emails WHERE email = $1',
    [normalized]
  );
  if (black.rows.length > 0) {
    throw new ApiError(
      403,
      'S tem e-poštnim naslovom ni več mogoče ustvariti novega računa, ker je bil izbrisan.'
    );
  }
  const existing = await getPool().query('SELECT 1 FROM users WHERE email = $1', [normalized]);
  if (existing.rows.length > 0) {
    throw new ApiError(409, 'Račun s tem e-poštnim naslovom že obstaja. Prijavi se.');
  }
  return normalized;
}

// 1. Registracija: ustvari kodo in jo vrne (pošiljanje opravi usmerjevalnik).
// Ponovno pošiljanje je omejeno: največ MAX_RESENDS-krat in z vsaj
// RESEND_COOLDOWN_MS premora med pošiljanji.
export async function createVerificationCode(email) {
  const normalized = await ensureEmailAvailable(email);
  const code = makeCode();
  const now = Date.now();

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT send_count, created_at, expires_at FROM verification_codes WHERE email = $1 FOR UPDATE',
      [normalized]
    );

    if (rows.length > 0) {
      const sent = Number(rows[0].send_count);
      const lastSent = Number(rows[0].created_at);
      const expired = now > Number(rows[0].expires_at);

      // Omejitve veljajo le, dokler koda še velja.
      if (!expired) {
        if (sent >= 1 + MAX_RESENDS) {
          throw new ApiError(
            429,
            'Dosegli ste največje število ponovnih pošiljanj kode. Počakaj, da koda poteče, in poskusi znova.'
          );
        }
        if (now - lastSent < RESEND_COOLDOWN_MS) {
          const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - lastSent)) / 1000);
          throw new ApiError(429, `Počakaj še ${wait} s, preden ponovno pošlješ kodo.`);
        }
      }

      // Če je koda že potekla, se števec ponastavi; sicer se poveča.
      const nextCount = expired ? 1 : sent + 1;
      await client.query(
        `UPDATE verification_codes
            SET code = $2, expires_at = $3, attempts = 0, verified = FALSE,
                created_at = $4, send_count = $5,
                registration_token_hash = NULL, registration_token_expires_at = NULL
          WHERE email = $1`,
        [normalized, code, now + CODE_TTL_MS, now, nextCount]
      );
    } else {
      await client.query(
        `INSERT INTO verification_codes (email, code, expires_at, attempts, verified, created_at, send_count)
         VALUES ($1, $2, $3, 0, FALSE, $4, 1)`,
        [normalized, code, now + CODE_TTL_MS, now]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  return { email: normalized, code };
}

// 2. Potrdi kodo.
export async function verifyCode(email, code) {
  const normalized = normalizeEmail(email);
  const client = await getPool().connect();
  let error;
  let registrationToken;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT code, expires_at, attempts FROM verification_codes WHERE email = $1 FOR UPDATE',
      [normalized]
    );
    if (rows.length === 0) {
      error = new ApiError(404, 'Najprej zahtevaj kodo za registracijo.');
    } else {
      const row = rows[0];
      if (Date.now() > Number(row.expires_at)) {
        await client.query('DELETE FROM verification_codes WHERE email = $1', [normalized]);
        error = new ApiError(410, 'Koda je potekla. Zahtevaj novo kodo.');
      } else if (Number(row.attempts) >= MAX_CODE_ATTEMPTS) {
        await client.query('DELETE FROM verification_codes WHERE email = $1', [normalized]);
        error = new ApiError(429, 'Preveč napačnih poskusov. Zahtevaj novo kodo.');
      } else {
        const given = Buffer.from(String(code || '').padStart(6, '0'));
        const expected = Buffer.from(String(row.code));
        if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
          await client.query(
            'UPDATE verification_codes SET attempts = attempts + 1 WHERE email = $1',
            [normalized]
          );
          error = new ApiError(401, 'Napačna koda. Poskusi znova.');
        } else {
          registrationToken = makeToken();
          await client.query(
            `UPDATE verification_codes
                SET verified = TRUE, attempts = 0, registration_token_hash = $2,
                    registration_token_expires_at = expires_at
              WHERE email = $1`,
            [normalized, hashToken(registrationToken)]
          );
        }
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  if (error) throw error;
  return { email: normalized, registrationToken };
}

// 3. Nastavi geslo in dokončaj registracijo.
export async function completeRegistration(registrationToken, password) {
  if (typeof registrationToken !== 'string' || registrationToken.length !== 64) {
    throw new ApiError(400, 'Najprej potrdi svoj e-poštni naslov s kodo.');
  }
  validatePassword(password);
  const p = getPool();
  const client = await p.connect();
  const token = makeToken();
  const now = Date.now();
  let user;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT email, verified, registration_token_expires_at
         FROM verification_codes
        WHERE registration_token_hash = $1
        FOR UPDATE`,
      [hashToken(registrationToken)]
    );
    if (rows.length === 0 || !rows[0].verified) {
      throw new ApiError(400, 'Najprej potrdi svoj e-poštni naslov s kodo.');
    }
    if (Date.now() > Number(rows[0].registration_token_expires_at)) {
      await client.query('DELETE FROM verification_codes WHERE email = $1', [rows[0].email]);
      throw new ApiError(410, 'Koda je potekla. Začni registracijo znova.');
    }
    const normalized = rows[0].email;
    const existing = await client.query('SELECT 1 FROM users WHERE email = $1', [normalized]);
    if (existing.rows.length > 0) {
      throw new ApiError(409, 'Račun s tem e-poštnim naslovom že obstaja. Prijavi se.');
    }
    const blacklisted = await client.query(
      'SELECT 1 FROM blacklisted_emails WHERE email = $1',
      [normalized]
    );
    if (blacklisted.rows.length > 0) {
      throw new ApiError(403, 'S tem e-poštnim naslovom ni več mogoče ustvariti novega računa.');
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const id = crypto.randomUUID();
    await client.query(
      `INSERT INTO users (id, email, password_hash, password_salt, tokens, tokens_updated_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, normalized, hash, salt, TOKEN_START, now, now]
    );
    await client.query('DELETE FROM verification_codes WHERE email = $1', [normalized]);
    await client.query(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(token), id, now, now + SESSION_TTL_MS]
    );
    await client.query('COMMIT');
    user = {
      email: normalized,
      tokens: TOKEN_START,
      nextTopUpHours: hoursUntilNextTopUp(now),
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  return {
    token,
    user,
  };
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new ApiError(
      400,
      `Geslo mora imeti vsaj ${MIN_PASSWORD_LENGTH} znakov.`
    );
  }
}

export async function login(email, password) {
  const normalized = normalizeEmail(email);
  const { rows } = await getPool().query(
    'SELECT id, email, password_hash, password_salt, tokens, tokens_updated_at FROM users WHERE email = $1',
    [normalized]
  );
  if (rows.length === 0 || !verifyPassword(password || '', rows[0].password_salt, rows[0].password_hash)) {
    throw new ApiError(401, 'Napačen e-poštni naslov ali geslo.');
  }
  const user = rows[0];
  const token = await createSession(user.id);
  const topped = dailyTopUp(user.tokens, user.tokens_updated_at);
  if (topped.tokens !== user.tokens || topped.updatedAt !== user.tokens_updated_at) {
    await getPool().query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
      topped.tokens,
      topped.updatedAt,
      user.id,
    ]);
  }
  return {
    token,
    user: {
      email: user.email,
      tokens: topped.tokens,
      nextTopUpHours: hoursUntilNextTopUp(topped.updatedAt),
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
    if (!verifyPassword(currentPassword || '', rows[0].password_salt, rows[0].password_hash)) {
      throw new ApiError(401, 'Trenutno geslo ni pravilno.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(newPassword, salt);
    await client.query('UPDATE users SET password_hash = $1, password_salt = $2 WHERE id = $3', [
      hash,
      salt,
      userId,
    ]);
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
        FOR UPDATE OF prt`,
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
    // Prekliči vse obstoječe prijave in porabi žeton (enkratna uporaba).
    await client.query('DELETE FROM sessions WHERE user_id = $1', [user.user_id]);
    await client.query('DELETE FROM password_reset_tokens WHERE token_hash = $1', [hashToken(token)]);
    await client.query(
      'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES ($1, $2, $3, $4)',
      [hashToken(sessionToken), user.user_id, now, now + SESSION_TTL_MS]
    );
    await client.query('COMMIT');

    const topped = dailyTopUp(user.tokens, user.tokens_updated_at);
    if (topped.tokens !== user.tokens || topped.updatedAt !== user.tokens_updated_at) {
      await getPool().query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
        topped.tokens,
        topped.updatedAt,
        user.user_id,
      ]);
    }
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

export async function spendTokensForTutorMessage(userId, chatId, message) {
  const p = getPool();
  const client = await p.connect();
  try {
    await client.query('BEGIN');
    const chat = await client.query(
      'SELECT 1 FROM chats WHERE id = $1 AND user_id = $2 FOR UPDATE',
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

    const remaining = topped.tokens - TUTOR_COST;
    await client.query('UPDATE users SET tokens = $1, tokens_updated_at = $2 WHERE id = $3', [
      remaining,
      topped.updatedAt,
      userId,
    ]);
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
