// Skupni usmerjevalnik za REST API (uporabljata ga lokalni strežnik in Vercel).
import {
  initDb,
  listDecks,
  createDeck,
  renameDeck,
  deleteDeck,
  addCards,
  updateCard,
  deleteCard,
  moveCard,
  applyScores,
} from './db.js';
import {
  ApiError,
  getUserByToken,
  getUserWithTokens,
  createVerificationCode,
  verifyCode,
  completeRegistration,
  login,
  changePassword,
  deleteAccount,
  deleteSession,
  spendTokens,
  TUTOR_COST,
  EXTRACT_COST,
} from './users.js';
import { sendVerificationEmail } from './mail.js';
import { streamTutor, extractCards, friendlyAiError } from './ai.js';

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 12 * 1024 * 1024) {
        reject(new ApiError(413, 'Zahteva je prevelika.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Neveljaven JSON v zahtevi.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  res.end(payload);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

async function getAuthUser(req) {
  const header = req.headers['authorization'] || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  try {
    return await getUserByToken(match[1]);
  } catch {
    return null;
  }
}

function sendApiError(res, err) {
  const status = err instanceof ApiError ? err.status : 500;
  const message = err instanceof ApiError ? err.message : err.message || 'Prišlo je do napake.';
  if (status >= 500) console.error(err);
  sendError(res, status, message);
}

// Pretočni odgovor za Tutorja (NDJSON: en dogodek na vrstico).
async function handleTutorStream(req, res, user) {
  const body = await readJson(req);
  const messages = Array.isArray(body.messages) ? body.messages : [];

  let remaining;
  try {
    remaining = await spendTokens(user.id, TUTOR_COST);
  } catch (err) {
    return sendApiError(res, err);
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const write = (obj) => {
    try {
      res.write(JSON.stringify(obj) + '\n');
    } catch {
      /* povezava je že zaprta */
    }
  };

  try {
    for await (const chunk of streamTutor(messages)) {
      write({ type: chunk.type, delta: chunk.delta });
    }
    write({ type: 'done', tokens: remaining });
  } catch (err) {
    write({ type: 'error', message: friendlyAiError(err) });
  }
  res.end();
}

export async function handleApi(req, res) {
  try {
    await initDb();
  } catch (err) {
    return sendError(res, 500, err.message || 'Baza ni na voljo.');
  }

  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean); // npr. ['api','decks','abc']
  const seg = parts[0] === 'api' ? parts.slice(1) : parts;
  const method = (req.method || 'GET').toUpperCase();

  try {
    // --- Prijava in registracija ---
    if (seg[0] === 'auth') {
      if (seg.length === 2 && seg[1] === 'register' && method === 'POST') {
        const body = await readJson(req);
        const { email, code } = await createVerificationCode(body.email);
        try {
          await sendVerificationEmail(email, code);
        } catch (err) {
          console.error('E-pošte ni bilo mogoče poslati:', err);
          return sendError(res, 502, 'Potrditvene kode ni bilo mogoče poslati. Poskusi znova čez trenutek.');
        }
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 2 && seg[1] === 'verify' && method === 'POST') {
        const body = await readJson(req);
        const result = await verifyCode(body.email, body.code);
        return sendJson(res, 200, { ok: true, email: result.email });
      }
      if (seg.length === 2 && seg[1] === 'complete' && method === 'POST') {
        const body = await readJson(req);
        const result = await completeRegistration(body.email, body.password);
        return sendJson(res, 200, result);
      }
      if (seg.length === 2 && seg[1] === 'login' && method === 'POST') {
        const body = await readJson(req);
        const result = await login(body.email, body.password);
        return sendJson(res, 200, result);
      }
      if (seg.length === 2 && seg[1] === 'logout' && method === 'POST') {
        const header = req.headers['authorization'] || '';
        const match = header.match(/^Bearer\s+(.+)$/i);
        if (match) await deleteSession(match[1]);
        return sendJson(res, 200, { ok: true });
      }
    }

    // --- Zahteve, ki potrebujejo prijavo ---
    const user = await getAuthUser(req);

    if (seg[0] === 'me' && method === 'GET') {
      if (!user) return sendError(res, 401, 'Prijavi se.');
      const profile = await getUserWithTokens(user.id);
      return sendJson(res, 200, {
        user: {
          email: profile.email,
          tokens: profile.tokens,
          nextTopUpHours: profile.nextTopUpHours,
        },
      });
    }

    if (seg[0] === 'auth' && seg[1] === 'change-password' && method === 'POST') {
      if (!user) return sendError(res, 401, 'Prijavi se.');
      const body = await readJson(req);
      await changePassword(user.id, body.currentPassword, body.newPassword);
      return sendJson(res, 200, { ok: true });
    }

    if (seg[0] === 'auth' && seg[1] === 'delete' && method === 'POST') {
      if (!user) return sendError(res, 401, 'Prijavi se.');
      await deleteAccount(user.id);
      return sendJson(res, 200, { ok: true });
    }

    // --- Umetna inteligenca (poraba kreditov je na strežniku) ---
    if (seg[0] === 'ai') {
      if (seg[1] === 'tutor' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        return handleTutorStream(req, res, user);
      }
      if (seg[1] === 'extract' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        if (!body.image || typeof body.image !== 'string') {
          return sendError(res, 400, 'Manjka slika.');
        }
        let remaining;
        try {
          remaining = await spendTokens(user.id, EXTRACT_COST);
        } catch (err) {
          return sendApiError(res, err);
        }
        try {
          const cards = await extractCards(body.image);
          return sendJson(res, 200, { cards, tokens: remaining });
        } catch (err) {
          return sendApiError(res, new ApiError(502, friendlyAiError(err)));
        }
      }
    }

    if (seg[0] === 'decks') {
      if (seg.length === 1 && method === 'GET') {
        return sendJson(res, 200, { decks: await listDecks() });
      }
      if (seg.length === 1 && method === 'POST') {
        const body = await readJson(req);
        const deck = await createDeck(body);
        return sendJson(res, 201, { deck });
      }
      if (seg.length === 2 && method === 'PATCH') {
        const body = await readJson(req);
        const deck = await renameDeck(seg[1], body.name);
        return sendJson(res, 200, { deck });
      }
      if (seg.length === 2 && method === 'DELETE') {
        await deleteDeck(seg[1]);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && seg[2] === 'cards' && method === 'POST') {
        const body = await readJson(req);
        const cards = await addCards(seg[1], body.cards || []);
        return sendJson(res, 201, { cards });
      }
      if (seg.length === 3 && seg[2] === 'complete' && method === 'POST') {
        const body = await readJson(req);
        const deck = await applyScores(seg[1], body.scores || {});
        return sendJson(res, 200, { deck });
      }
    }

    if (seg[0] === 'cards') {
      if (seg.length === 2 && method === 'PATCH') {
        const body = await readJson(req);
        const card = await updateCard(seg[1], body);
        return sendJson(res, 200, { card });
      }
      if (seg.length === 2 && method === 'DELETE') {
        await deleteCard(seg[1]);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && seg[2] === 'move' && method === 'POST') {
        const body = await readJson(req);
        const card = await moveCard(seg[1], body.deckId);
        return sendJson(res, 200, { card });
      }
    }

    return sendError(res, 404, 'Neznan naslov.');
  } catch (err) {
    return sendApiError(res, err);
  }
}
