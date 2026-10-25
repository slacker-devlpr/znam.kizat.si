// Skupni usmerjevalnik za REST API (uporabljata ga lokalni strežnik in Vercel).
import {
  initDb,
  listDecks,
  createDeck,
  renameDeck,
  deleteDeck,
  addCards,
  getCard,
  updateCard,
  deleteCard,
  moveCard,
  applyScores,
  resetDeckProgress,
  listChats,
  getChat,
  createChat,
  renameChat,
  deleteChat,
  listMessages,
  addMessage,
  createShareRequest,
  listPendingShares,
  resolveShareRequest,
} from './db.js';
import {
  ApiError,
  getUserByToken,
  getUserByEmail,
  getUserWithTokens,
  createVerificationCode,
  verifyCode,
  completeRegistration,
  login,
  changePassword,
  requestPasswordReset,
  resetPassword,
  deleteAccount,
  deleteSession,
  spendTokens,
  spendTokensForTutorMessage,
  rateLimit,
  EXTRACT_COST,
} from './users.js';
import { sendVerificationEmail, sendPasswordResetEmail } from './mail.js';
import { streamTutor, generateChatTitle, extractCards, friendlyAiError } from './ai.js';

// Omejitve dolžin vnosov (preprečujejo prevelike ali zlonamerne podatke).
const MAX_DECK_NAME = 100;
const MAX_CARD_TEXT = 4000;
const MAX_CHAT_TITLE = 100;
const MAX_MESSAGE_TEXT = 20000;
const MAX_IMAGE_CHARS = 8_000_000;
const MAX_AI_INPUT_CHARS = 16000; // skupna dolžina vhoda v model (zgodovina)
const CARD_TYPES = new Set(['oneway', 'twoway', 'cloze']);

// Omejitve pogostosti (15-minutno okno) za prijavo, registracijo in AI.
const RATE = {
  registerIp: { windowMs: 15 * 60 * 1000, max: 5 },
  registerEmail: { windowMs: 15 * 60 * 1000, max: 3 },
  verifyIp: { windowMs: 15 * 60 * 1000, max: 10 },
  verifyEmail: { windowMs: 15 * 60 * 1000, max: 10 },
  loginIp: { windowMs: 15 * 60 * 1000, max: 20 },
  loginEmail: { windowMs: 15 * 60 * 1000, max: 5 },
  forgotIp: { windowMs: 15 * 60 * 1000, max: 5 },
  forgotEmail: { windowMs: 15 * 60 * 1000, max: 3 },
  resetIp: { windowMs: 15 * 60 * 1000, max: 10 },
  tutorUser: { windowMs: 15 * 60 * 1000, max: 40 },
  tutorIp: { windowMs: 15 * 60 * 1000, max: 120 },
  extractUser: { windowMs: 15 * 60 * 1000, max: 20 },
  extractIp: { windowMs: 15 * 60 * 1000, max: 60 },
};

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
        reject(new ApiError(400, 'Neveljaven JSON v zahtevi.'));
      }
    });
    req.on('error', reject);
  });
}

// Varnostne glave, ki jih dodamo vsem API odgovorom.
function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(payload));
  applySecurityHeaders(res);
  res.end(payload);
}

function sendError(res, status, message, code) {
  const body = { error: message };
  if (code) body.code = code;
  sendJson(res, status, body);
}

// Pravi naslov odjemalca (tudi za Vercel, ki ga pošlje v x-forwarded-for).
function clientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

// Sejni piškotek (HttpOnly, Secure, SameSite) — žeton ni dostopen JavaScriptu.
const SESSION_COOKIE = 'znam_session';
const SESSION_COOKIE_MAX_AGE = 14 * 24 * 60 * 60; // 14 dni v sekundah

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key) {
      // Poškodovan piškotek (napačno URL kodiran) ne sme podreti zahteve.
      try {
        out[key] = decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        out[key] = part.slice(idx + 1).trim();
      }
    }
  }
  return out;
}

function requestIsSecure(req) {
  return req.headers['x-forwarded-proto'] === 'https' || req.socket?.encrypted === true;
}

// Osnovni naslov spletne aplikacije za povezave v e-pošti (npr. ponastavitev gesla).
// Prednost ima APP_URL. V razvoju (http) glava Origin pravilno pokaže na Vite dev
// strežnik (localhost:5173), ker glava Host kaže na API strežnik (localhost:8787).
// V produkciji (https) posrednik nastavi pravi gostitelj, zato uporabimo to glavo.
function appBaseUrl(req) {
  const configured = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  const secure = requestIsSecure(req);
  if (!secure) {
    const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
    if (origin) return origin;
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  return `${secure ? 'https' : 'http'}://${host}`;
}

function setSessionCookie(req, res, token) {
  const secure = requestIsSecure(req);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE}; SameSite=Lax${secure ? '; Secure' : ''}`
  );
}

function clearSessionCookie(req, res) {
  const secure = requestIsSecure(req);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure ? '; Secure' : ''}`
  );
}

function getSessionToken(req) {
  const header = req.headers['authorization'] || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (match) return match[1];
  return parseCookies(req.headers['cookie'])[SESSION_COOKIE] || null;
}

async function getAuthUser(req) {
  const token = getSessionToken(req);
  if (!token) return null;
  try {
    return await getUserByToken(token);
  } catch {
    return null;
  }
}

function sendApiError(res, err) {
  const status = err instanceof ApiError ? err.status : 500;
  // Notranjih podrobnosti napak ne razkrivamo odjemalcu.
  const message =
    err instanceof ApiError ? err.message : 'Prišlo je do napake na strežniku.';
  if (status >= 500) console.error(err);
  sendError(res, status, message, err instanceof ApiError ? err.code : undefined);
}

// Normalizira in omeji niz vnosa na dovoljeno dolžino.
function cleanText(value, maxLen) {
  return typeof value === 'string' ? value.slice(0, maxLen) : '';
}

// Omeji identifikatorje (id), ki jih pošlje odjemalec, na varno dolžino.
function cleanId(value) {
  return typeof value === 'string' ? value.slice(0, 64) : '';
}

function cleanCardInput(card) {
  const type = card?.type == null ? 'oneway' : card.type;
  if (!CARD_TYPES.has(type)) throw new ApiError(400, 'Neveljavna vrsta flashcarda.');

  const front = cleanText(card?.front, MAX_CARD_TEXT);
  const back = cleanText(card?.back, MAX_CARD_TEXT);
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

// Sestavi vhod za model iz zgodovine pogovora, pri čemer omeji skupno dolžino
// (novejša sporočila imajo prednost), da ne presežemo konteksta modela.
function buildAiInput(messages) {
  const mapped = messages.map((m) => ({
    role: m.role,
    text: m.text || '',
    image: m.image || null,
  }));
  let total = 0;
  const kept = [];
  for (let i = mapped.length - 1; i >= 0; i--) {
    const m = mapped[i];
    const len = m.text.length + (m.image ? m.image.length : 0);
    if (kept.length > 0 && total + len > MAX_AI_INPUT_CHARS) break;
    kept.unshift(m);
    total += len;
  }
  return kept;
}

// Pretočni odgovor za Tutorja (NDJSON: en dogodek na vrstico) s shranjevanjem
// sporočil v bazo, tako da ima vsak uporabnik svojo zgodovino pogovorov.
async function handleChatMessage(req, res, user, chatId) {
  await rateLimit(`ai:tutor:user:${user.id}`, RATE.tutorUser);
  await rateLimit(`ai:tutor:ip:${clientIp(req)}`, RATE.tutorIp);
  const body = await readJson(req);
  const text = cleanText(body.text, MAX_MESSAGE_TEXT);
  const image =
    typeof body.image === 'string' && body.image.startsWith('data:image/')
      ? body.image.slice(0, MAX_IMAGE_CHARS)
      : null;
  if (!text && !image) {
    return sendError(res, 400, 'Sporočilo je prazno.');
  }

  let charged;
  try {
    charged = await spendTokensForTutorMessage(user.id, chatId, { role: 'user', text, image });
  } catch (err) {
    return sendApiError(res, err);
  }
  if (!charged) return sendError(res, 404, 'Pogovor ne obstaja.');
  const { message: userMsg, remaining } = charged;

  const history = await listMessages(user.id, chatId);
  const aiMessages = buildAiInput(history);

  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  applySecurityHeaders(res);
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

  let reasoning = '';
  let fullText = '';
  try {
    for await (const chunk of streamTutor(aiMessages)) {
      if (chunk.type === 'reasoning') {
        reasoning += chunk.delta;
        write({ type: 'reasoning', delta: chunk.delta });
      } else if (chunk.type === 'text') {
        fullText += chunk.delta;
        write({ type: 'text', delta: chunk.delta });
      }
    }
    const assistantMsg = await addMessage(user.id, chatId, {
      role: 'assistant',
      text: fullText,
      reasoning,
    });
    write({ type: 'done', tokens: remaining, userMessage: userMsg, assistantMessage: assistantMsg });
  } catch (err) {
    if (fullText) {
      await addMessage(user.id, chatId, { role: 'assistant', text: fullText, reasoning }).catch(() => {});
    }
    write({ type: 'error', message: friendlyAiError(err) });
  }
  res.end();
}

export async function handleApi(req, res) {
  try {
    await initDb();
  } catch (err) {
    console.error(err);
    return sendError(res, 500, 'Baza ni na voljo.');
  }

  const url = new URL(req.url, 'http://localhost');
  // Na Vercelu rewrites preusmerijo /api/* na api/index.js in pravo pot
  // posredujejo prek ?__path=... (catch-all [...path] je Next.js konvencija,
  // ki pri navadnih Vercel funkcijah ne ujame gnezdenih poti). Lokalno in
  // kadar parametra ni, se pot prebere neposredno iz naslova.
  const forwarded = url.searchParams.get('__path');
  const path = forwarded !== null ? forwarded : url.pathname;
  const parts = path.split('/').filter(Boolean); // npr. ['api','decks','abc']
  const seg = parts[0] === 'api' ? parts.slice(1) : parts;
  const method = (req.method || 'GET').toUpperCase();

  try {
    // --- Prijava in registracija (z omejitvijo pogostosti zahtev) ---
    if (seg[0] === 'auth') {
      if (seg.length === 2 && seg[1] === 'register' && method === 'POST') {
        const body = await readJson(req);
        const ip = clientIp(req);
        const normalized = String(body.email || '').trim().toLowerCase();
        await rateLimit(`reg:ip:${ip}`, RATE.registerIp);
        await rateLimit(`reg:em:${normalized}`, RATE.registerEmail);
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
        const normalized = String(body.email || '').trim().toLowerCase();
        await rateLimit(`verify:ip:${clientIp(req)}`, RATE.verifyIp);
        await rateLimit(`verify:em:${normalized}`, RATE.verifyEmail);
        const result = await verifyCode(body.email, body.code);
        return sendJson(res, 200, {
          ok: true,
          email: result.email,
          registrationToken: result.registrationToken,
        });
      }
      if (seg.length === 2 && seg[1] === 'complete' && method === 'POST') {
        const body = await readJson(req);
        const result = await completeRegistration(body.registrationToken, body.password);
        setSessionCookie(req, res, result.token);
        return sendJson(res, 200, { user: result.user });
      }
      if (seg.length === 2 && seg[1] === 'login' && method === 'POST') {
        const body = await readJson(req);
        const normalized = String(body.email || '').trim().toLowerCase();
        await rateLimit(`login:ip:${clientIp(req)}`, RATE.loginIp);
        await rateLimit(`login:em:${normalized}`, RATE.loginEmail);
        const result = await login(body.email, body.password);
        setSessionCookie(req, res, result.token);
        return sendJson(res, 200, { user: result.user });
      }
      if (seg.length === 2 && seg[1] === 'logout' && method === 'POST') {
        const token = getSessionToken(req);
        if (token) await deleteSession(token);
        clearSessionCookie(req, res);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 2 && seg[1] === 'forgot-password' && method === 'POST') {
        const body = await readJson(req);
        const normalized = String(body.email || '').trim().toLowerCase();
        await rateLimit(`forgot:ip:${clientIp(req)}`, RATE.forgotIp);
        await rateLimit(`forgot:em:${normalized}`, RATE.forgotEmail);
        const result = await requestPasswordReset(body.email);
        if (result) {
          try {
            const resetUrl = `${appBaseUrl(req)}/?reset=${encodeURIComponent(result.token)}`;
            await sendPasswordResetEmail(result.email, resetUrl);
          } catch (err) {
            console.error('E-pošte za ponastavitev gesla ni bilo mogoče poslati:', err);
          }
        }
        // Ne razkrijemo, ali e-poštni naslov obstaja.
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 2 && seg[1] === 'reset-password' && method === 'POST') {
        const body = await readJson(req);
        await rateLimit(`reset:ip:${clientIp(req)}`, RATE.resetIp);
        const result = await resetPassword(body.token, body.password);
        setSessionCookie(req, res, result.token);
        return sendJson(res, 200, { user: result.user });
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
      const result = await changePassword(user.id, body.currentPassword, body.newPassword);
      setSessionCookie(req, res, result.token);
      return sendJson(res, 200, { ok: true });
    }

    if (seg[0] === 'auth' && seg[1] === 'delete' && method === 'POST') {
      if (!user) return sendError(res, 401, 'Prijavi se.');
      await deleteAccount(user.id);
      return sendJson(res, 200, { ok: true });
    }


    // --- Umetna inteligenca (poraba kreditov je na strežniku) ---
    if (seg[0] === 'ai') {
      if (seg[1] === 'extract' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        await rateLimit(`ai:extract:user:${user.id}`, RATE.extractUser);
        await rateLimit(`ai:extract:ip:${clientIp(req)}`, RATE.extractIp);
        const body = await readJson(req);
        const image =
          typeof body.image === 'string' && body.image.startsWith('data:image/')
            ? body.image.slice(0, MAX_IMAGE_CHARS)
            : null;
        if (!image) {
          return sendError(res, 400, 'Manjka slika.');
        }
        let remaining;
        try {
          remaining = await spendTokens(user.id, EXTRACT_COST);
        } catch (err) {
          return sendApiError(res, err);
        }
        try {
          const cards = await extractCards(image);
          return sendJson(res, 200, { cards, tokens: remaining });
        } catch (err) {
          return sendApiError(res, new ApiError(502, friendlyAiError(err)));
        }
      }
    }

    // --- Pogovori (Tutor) — vsi podatki so vezani na uporabnika ---
    if (seg[0] === 'chats') {
      if (seg.length === 1 && method === 'GET') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        return sendJson(res, 200, { chats: await listChats(user.id) });
      }
      if (seg.length === 1 && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const chat = await createChat(user.id, { title: cleanText(body.title, MAX_CHAT_TITLE) });
        return sendJson(res, 201, { chat });
      }
      if (seg.length === 2 && method === 'GET') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const chat = await getChat(user.id, seg[1]);
        if (!chat) return sendError(res, 404, 'Pogovor ne obstaja.');
        return sendJson(res, 200, { chat });
      }
      if (seg.length === 2 && method === 'PATCH') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const chat = await renameChat(user.id, seg[1], cleanText(body.title, MAX_CHAT_TITLE));
        if (!chat) return sendError(res, 404, 'Pogovor ne obstaja.');
        return sendJson(res, 200, { chat });
      }
      if (seg.length === 3 && seg[2] === 'title' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        await rateLimit(`ai:tutor:user:${user.id}`, RATE.tutorUser);
        await rateLimit(`ai:tutor:ip:${clientIp(req)}`, RATE.tutorIp);
        const chat = await getChat(user.id, seg[1]);
        if (!chat) return sendError(res, 404, 'Pogovor ne obstaja.');
        const body = await readJson(req);
        const content = cleanText(body.content, MAX_MESSAGE_TEXT);
        if (!content.trim()) return sendError(res, 400, 'Vsebina za naslov je prazna.');
        let title;
        try {
          title = await generateChatTitle(content);
        } catch (err) {
          return sendApiError(res, new ApiError(502, friendlyAiError(err)));
        }
        const renamed = await renameChat(user.id, seg[1], cleanText(title, MAX_CHAT_TITLE));
        if (!renamed) return sendError(res, 404, 'Pogovor ne obstaja.');
        return sendJson(res, 200, { chat: renamed });
      }
      if (seg.length === 2 && method === 'DELETE') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        await deleteChat(user.id, seg[1]);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && seg[2] === 'messages' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        return handleChatMessage(req, res, user, seg[1]);
      }
    }


    // --- Kompleti (vsi podatki so vezani na prijavljenega uporabnika) ---
    if (seg[0] === 'decks') {
      if (seg.length === 1 && method === 'GET') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        return sendJson(res, 200, { decks: await listDecks(user.id) });
      }
      if (seg.length === 1 && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const name = cleanText(body.name, MAX_DECK_NAME);
        if (!name) return sendError(res, 400, 'Komplet potrebuje ime.');
        const cards = (Array.isArray(body.cards) ? body.cards : []).map(cleanCardInput);
        const deck = await createDeck(user.id, {
          id: cleanId(body.id),
          name,
          practised: Number(body.practised) || 0,
          cards,
        });
        return sendJson(res, 201, { deck });
      }
      if (seg.length === 2 && method === 'PATCH') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const deck = await renameDeck(user.id, seg[1], cleanText(body.name, MAX_DECK_NAME));
        if (!deck) return sendError(res, 404, 'Komplet ne obstaja.');
        return sendJson(res, 200, { deck });
      }
      if (seg.length === 2 && method === 'DELETE') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        await deleteDeck(user.id, seg[1]);
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && seg[2] === 'cards' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const cards = (Array.isArray(body.cards) ? body.cards : []).map(cleanCardInput);
        const created = await addCards(user.id, seg[1], cards);
        if (created === null) return sendError(res, 404, 'Komplet ne obstaja.');
        return sendJson(res, 201, { cards: created });
      }
      if (seg.length === 3 && seg[2] === 'complete' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const deck = await applyScores(user.id, seg[1], body.scores || {});
        if (!deck) return sendError(res, 404, 'Komplet ne obstaja.');
        return sendJson(res, 200, { deck });
      }
      if (seg.length === 3 && seg[2] === 'reset' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const deck = await resetDeckProgress(user.id, seg[1]);
        if (!deck) return sendError(res, 404, 'Komplet ne obstaja.');
        return sendJson(res, 200, { deck });
      }
    }

    // --- Flashcardi ---
    if (seg[0] === 'cards') {
      if (seg.length === 2 && method === 'PATCH') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const patch = {};
        if (body.front !== undefined) patch.front = cleanText(body.front, MAX_CARD_TEXT);
        if (body.back !== undefined) patch.back = cleanText(body.back, MAX_CARD_TEXT);
        if (body.type !== undefined) {
          if (!CARD_TYPES.has(body.type)) return sendError(res, 400, 'Neveljavna vrsta flashcarda.');
          patch.type = body.type;
        }
        if (body.score !== undefined) patch.score = body.score;
        if (patch.front !== undefined || patch.back !== undefined || patch.type !== undefined) {
          const existing = await getCard(user.id, seg[1]);
          if (!existing) return sendError(res, 404, 'Flashcard ne obstaja.');
          const front = patch.front ?? existing.front;
          const back = patch.back ?? existing.back;
          const type = patch.type ?? existing.type ?? 'oneway';
          if (type === 'cloze' && (!back || front.split(back).length !== 2)) {
            return sendError(
              res,
              400,
              'Odgovor pri kartici »Dopolni« mora biti v stavku natanko enkrat.'
            );
          }
        }
        const card = await updateCard(user.id, seg[1], patch);
        if (!card) return sendError(res, 404, 'Flashcard ne obstaja.');
        return sendJson(res, 200, { card });
      }
      if (seg.length === 2 && method === 'DELETE') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const ok = await deleteCard(user.id, seg[1]);
        if (!ok) return sendError(res, 404, 'Flashcard ne obstaja.');
        return sendJson(res, 200, { ok: true });
      }
      if (seg.length === 3 && seg[2] === 'move' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const card = await moveCard(user.id, seg[1], body.deckId);
        if (!card) return sendError(res, 404, 'Flashcard ali komplet ne obstaja.');
        return sendJson(res, 200, { card });
      }
    }

    // --- Deljenje kompletov s sošolci ---
    if (seg[0] === 'shares') {
      if (seg.length === 1 && method === 'GET') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const requests = await listPendingShares(user.id);
        return sendJson(res, 200, { requests });
      }
      if (seg.length === 1 && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const deckId = cleanId(body.deckId);
        const email = String(body.email || '').trim().toLowerCase();
        if (!deckId || !email) return sendError(res, 400, 'Manjka komplet ali e-poštni naslov.');
        const target = await getUserByEmail(email);
        if (!target) return sendError(res, 404, 'Uporabnika s tem e-poštnim naslovom še ni v Znam.');
        if (target.id === user.id) return sendError(res, 400, 'Kompleta ne moreš deliti s samim seboj.');
        const result = await createShareRequest(user.id, deckId, target.id);
        if (!result) return sendError(res, 404, 'Komplet ne obstaja.');
        return sendJson(res, 201, result);
      }
      if (seg.length === 2 && seg[1] === 'respond' && method === 'POST') {
        if (!user) return sendError(res, 401, 'Prijavi se.');
        const body = await readJson(req);
        const result = await resolveShareRequest(cleanId(body.requestId), user.id, Boolean(body.accept));
        if (!result) return sendError(res, 404, 'Zahteva ne obstaja.');
        return sendJson(res, 200, result);
      }
    }

    return sendError(res, 404, 'Neznan naslov.');
  } catch (err) {
    return sendApiError(res, err);
  }
}
