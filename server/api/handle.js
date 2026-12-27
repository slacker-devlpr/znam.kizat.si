// Shared API entrypoint for the local server and Vercel.
import { initDb } from '../database/db.js';
import { getAuthUser, sendApiError, sendError, assertSameOrigin } from './http.js';
import { parseApiRequest } from './route-request.js';
import { handlePublicAuthRoutes, handleAccountRoutes } from './auth-routes.js';
import { handleAiRoutes } from './ai-routes.js';
import { handleChatRoutes } from './chat-routes.js';
import { handleDeckRoutes } from './deck-routes.js';
import { handleShareRoutes } from './share-routes.js';

const authenticatedRoutes = [
  handleAccountRoutes,
  handleAiRoutes,
  handleChatRoutes,
  handleDeckRoutes,
  handleShareRoutes,
];

export async function handleApi(req, res) {
  try {
    await initDb();
  } catch (err) {
    console.error(err);
    return sendError(res, 500, 'Baza ni na voljo.');
  }

  const { url, segments: seg, method } = parseApiRequest(req);

  try {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) assertSameOrigin(req);
    const publicContext = { req, res, seg, method };
    if (await handlePublicAuthRoutes(publicContext)) return;

    const user = await getAuthUser(req);
    const context = { req, res, url, seg, method, user };
    for (const handleRoute of authenticatedRoutes) {
      if (await handleRoute(context)) return;
    }

    return sendError(res, 404, 'Neznan naslov.');
  } catch (err) {
    return sendApiError(res, err);
  }
}
