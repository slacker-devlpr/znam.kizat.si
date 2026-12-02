import {
  listChats,
  getChat,
  createChat,
  renameChat,
  renameChatIfUnchanged,
  deleteChat,
  restoreChat,
  recordDeckActionDecision,
  recordMessageFeedback,
  CHATS_PAGE_SIZE,
} from '../database/db.js';
import {
  ApiError,
  rateLimit,
} from '../accounts/users.js';
import { generateChatTitle, friendlyAiError } from '../ai/ai.js';
import { readJson, sendJson, sendError, sendApiError, clientIp } from './http.js';
import { cleanPageNumber, cleanText, MAX_CHAT_TITLE, MAX_MESSAGE_TEXT } from './validation.js';
import { handleChatMessage } from './tutor.js';
import { RATE } from './rate-limits.js';

export async function handleChatRoutes({ req, res, url, seg, method, user }) {
  if (seg[0] !== 'chats') return false;

  if (seg.length === 1 && method === 'GET') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const limit = cleanPageNumber(url.searchParams.get('limit'), {
      fallback: CHATS_PAGE_SIZE,
      min: 1,
      max: CHATS_PAGE_SIZE,
    });
    const offset = cleanPageNumber(url.searchParams.get('offset'), {
      fallback: 0,
      min: 0,
      max: 100000,
    });
    const page = await listChats(user.id, { limit: limit + 1, offset });
    sendJson(res, 200, {
      chats: page.slice(0, limit),
      hasMore: page.length > limit,
    });
    return true;
  }

  if (seg.length === 1 && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const chat = await createChat(user.id, { title: cleanText(body.title, MAX_CHAT_TITLE) });
    sendJson(res, 201, { chat });
    return true;
  }

  if (seg.length === 2 && method === 'GET') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const chat = await getChat(user.id, seg[1]);
    if (!chat) {
      sendError(res, 404, 'Pogovor ne obstaja.');
      return true;
    }
    sendJson(res, 200, { chat });
    return true;
  }

  if (seg.length === 2 && method === 'PATCH') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const title = cleanText(body?.title, MAX_CHAT_TITLE).trim();
    if (!title) {
      sendError(res, 400, 'Ime pogovora ne sme biti prazno.');
      return true;
    }
    const chat = await renameChat(user.id, seg[1], title);
    if (!chat) {
      sendError(res, 404, 'Pogovor ne obstaja.');
      return true;
    }
    sendJson(res, 200, { chat });
    return true;
  }

  if (seg.length === 3 && seg[2] === 'title' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await rateLimit(`ai:tutor:user:${user.id}`, RATE.tutorUser);
    await rateLimit(`ai:tutor:ip:${clientIp(req)}`, RATE.tutorIp);
    const chat = await getChat(user.id, seg[1]);
    if (!chat) {
      sendError(res, 404, 'Pogovor ne obstaja.');
      return true;
    }
    const body = await readJson(req);
    const content = cleanText(body.content, MAX_MESSAGE_TEXT);
    if (!content.trim()) {
      sendError(res, 400, 'Vsebina za naslov je prazna.');
      return true;
    }
    let title;
    try {
      title = await generateChatTitle(content);
    } catch (err) {
      sendApiError(res, new ApiError(502, friendlyAiError(err)));
      return true;
    }
    const renamed = await renameChatIfUnchanged(
      user.id,
      seg[1],
      cleanText(title, MAX_CHAT_TITLE),
      chat.title
    );
    if (!renamed) {
      sendError(res, 404, 'Pogovor ne obstaja.');
      return true;
    }
    sendJson(res, 200, { chat: renamed });
    return true;
  }

  if (seg.length === 2 && method === 'DELETE') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const deleted = await deleteChat(user.id, seg[1]);
    if (!deleted) {
      sendError(res, 404, 'Pogovor ne obstaja.');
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
    const restored = await restoreChat(user.id, seg[1]);
    if (!restored) {
      sendError(res, 409, 'Pogovora ni mogoče obnoviti.');
      return true;
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  if (seg.length === 3 && seg[2] === 'messages' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await handleChatMessage(req, res, user, seg[1]);
    return true;
  }

  if (
    seg.length === 5 &&
    seg[2] === 'messages' &&
    seg[4] === 'feedback' &&
    method === 'POST'
  ) {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const feedback = body.feedback ?? null;
    if (feedback !== null && feedback !== 'like' && feedback !== 'dislike') {
      sendError(res, 400, 'Neveljavna ocena.');
      return true;
    }
    const result = await recordMessageFeedback(user.id, seg[1], seg[3], feedback);
    if (!result) {
      sendError(res, 404, 'Sporočilo ne obstaja.');
      return true;
    }
    sendJson(res, 200, { message: result });
    return true;
  }

  if (
    seg.length === 5 &&
    seg[2] === 'messages' &&
    seg[4] === 'deck-action-decision' &&
    method === 'POST'
  ) {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    if (
      (body.decision !== 'accepted' && body.decision !== 'rejected') ||
      (body.applied !== undefined && typeof body.applied !== 'boolean') ||
      (body.decision === 'rejected' && body.applied === true)
    ) {
      sendError(res, 400, 'Neveljavna odločitev o predlogu.');
      return true;
    }
    const result = await recordDeckActionDecision(
      user.id,
      seg[1],
      seg[3],
      body.decision,
      body.applied === true
    );
    if (!result) {
      sendError(res, 404, 'Predlog ne obstaja.');
      return true;
    }
    sendJson(res, 200, { message: result });
    return true;
  }

  return false;
}
