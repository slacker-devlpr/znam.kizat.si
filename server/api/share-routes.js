import { createShareRequest, listPendingShares, resolveShareRequest } from '../database/db.js';
import { getUserByEmail } from '../accounts/users.js';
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
    const body = await readJson(req);
    const deckId = cleanId(body.deckId);
    const email = String(body.email || '').trim().toLowerCase();
    if (!deckId || !email) {
      sendError(res, 400, 'Manjka komplet ali e-poštni naslov.');
      return true;
    }
    const target = await getUserByEmail(email);
    if (!target) {
      sendError(res, 404, 'Uporabnika s tem e-poštnim naslovom še ni v Znam.');
      return true;
    }
    if (target.id === user.id) {
      sendError(res, 400, 'Kompleta ne moreš deliti s samim seboj.');
      return true;
    }
    const result = await createShareRequest(user.id, deckId, target.id);
    if (!result) {
      sendError(res, 404, 'Komplet ne obstaja.');
      return true;
    }
    sendJson(res, 201, result);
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
