import { createShareRequest, listPendingShares, resolveShareRequest } from '../database/db.js';
import { getUserByEmail, rateLimit } from '../accounts/users.js';
import { RATE } from './rate-limits.js';
import { readJson, sendJson, sendError } from './http.js';
import { cleanId } from './validation.js';

export async function handleShareRoutes({ req, res, seg, method, user }) {
  if (seg[0] !== 'shares') return false;

  if (seg.length === 1 && method === 'GET') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const requests = await listPendingShares(user.id);
    sendJson(res, 200, { requests });
    return true;
  }

  if (seg.length === 1 && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await rateLimit(`share:user:${user.id}`, RATE.shareUser);
    const body = await readJson(req);
    const deckId = cleanId(body.deckId);
    const email = String(body.email || '').trim().toLowerCase();
    if (!deckId || !email) {
      sendError(res, 400, 'Manjka komplet ali e-poštni naslov.');
      return true;
    }
    const target = await getUserByEmail(email);
    if (target && target.id !== user.id) {
      await createShareRequest(user.id, deckId, target.id);
    }
    sendJson(res, 202, { ok: true });
    return true;
  }

  if (seg.length === 2 && seg[1] === 'respond' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    const result = await resolveShareRequest(cleanId(body.requestId), user.id, Boolean(body.accept));
    if (!result) {
      sendError(res, 404, 'Zahteva ne obstaja.');
      return true;
    }
    sendJson(res, 200, result);
    return true;
  }

  return false;
}
