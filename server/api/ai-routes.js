import { handleUpload } from '@vercel/blob/client';
import {
  ApiError,
  rateLimit,
  spendTokens,
  EXTRACT_COST,
} from '../accounts/users.js';
import {
  extractCards,
  friendlyAiError,
  AiOutputLimitError,
} from '../ai/ai.js';
import { NoExtractableTextError } from '../ai/document-text.js';
import {
  createFlashcardSourcePath,
  deleteFlashcardSource,
  flashcardSourceUploadConstraints,
  getFlashcardSource,
  isOwnedFlashcardSourcePath,
} from '../ai/flashcard-upload.js';
import {
  readJson,
  readUpload,
  sendJson,
  sendError,
  clientIp,
  sendApiError,
} from './http.js';
import {
  isSupportedFlashcardSource,
  MAX_FLASHCARD_DIRECT_REQUEST_BYTES,
  MAX_FLASHCARD_DIRECT_UPLOAD_BYTES,
} from '../../shared/flashcardSources.js';
import { handleCardTutor } from './card-tutor.js';
import { RATE } from './rate-limits.js';

export async function handleAiRoutes({ req, res, seg, method, user }) {
  if (seg[0] !== 'ai') return false;

  if (seg[1] === 'upload-token' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    const body = await readJson(req);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendError(res, 400, 'Zahteva za nalaganje ni veljavna.');
      return true;
    }
    if (body.action === 'prepare') {
      try {
        sendJson(res, 200, {
          pathname: createFlashcardSourcePath(user.id, body.filename),
        });
      } catch (err) {
        if (err instanceof ApiError) {
          sendApiError(res, err);
          return true;
        }
        throw err;
      }
      return true;
    }

    const pathname = body.payload?.pathname;
    if (
      body.type !== 'blob.generate-client-token' ||
      !isOwnedFlashcardSourcePath(pathname, user.id)
    ) {
      sendError(res, 400, 'Zahteva za nalaganje ni veljavna.');
      return true;
    }
    await rateLimit(`ai:extract-upload:user:${user.id}`, RATE.extractUploadUser);
    await rateLimit(`ai:extract-upload:ip:${clientIp(req)}`, RATE.extractUploadIp);

    try {
      const result = await handleUpload({
        request: req,
        body,
        onBeforeGenerateToken: async (requestedPath) => {
          if (!isOwnedFlashcardSourcePath(requestedPath, user.id)) {
            throw new ApiError(400, 'Pot do datoteke ni veljavna.');
          }
          return {
            ...flashcardSourceUploadConstraints(),
            addRandomSuffix: false,
          };
        },
      });
      sendJson(res, 200, result);
    } catch (err) {
      if (err instanceof ApiError) {
        sendApiError(res, err);
        return true;
      }
      console.error('Vercel Blob client upload token error:', err);
      sendError(
        res,
        503,
        'Večjih datotek trenutno ni mogoče naložiti. Preveri zasebno Vercel Blob shrambo.'
      );
    }
    return true;
  }

  if (seg[1] === 'extract' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await rateLimit(`ai:extract:user:${user.id}`, RATE.extractUser);
    await rateLimit(`ai:extract:ip:${clientIp(req)}`, RATE.extractIp);
    let blobPathname = null;
    let response;
    let responseError;
    // Stanje po morebitnem obračunu; tudi ob neuspešni pretvorbi ga vrnemo
    // odjemalcu, da se prikaz kreditov takoj uskladi s strežnikom.
    let remaining;
    try {
      let upload;
      if (String(req.headers['content-type'] || '').includes('application/json')) {
        const body = await readJson(req);
        if (
          !body ||
          typeof body !== 'object' ||
          !isOwnedFlashcardSourcePath(body.pathname, user.id)
        ) {
          sendError(res, 400, 'Datoteke ni mogoče uporabiti. Naloži jo znova.');
          return true;
        }
        blobPathname = body.pathname;
        upload = await getFlashcardSource(blobPathname, user.id);
      } else {
        upload = await readUpload(req, {
          maxFileSize: MAX_FLASHCARD_DIRECT_UPLOAD_BYTES,
          maxRequestSize: MAX_FLASHCARD_DIRECT_REQUEST_BYTES,
        });
      }
      if (!isSupportedFlashcardSource(upload.filename)) {
        sendError(res, 400, 'Ta vrsta datoteke ni podprta.');
        return true;
      }

      try {
        remaining = await spendTokens(user.id, EXTRACT_COST);
        const cards = await extractCards(upload);
        response = { cards, tokens: remaining };
      } catch (err) {
        responseError =
          err instanceof ApiError
            ? err
            : err instanceof NoExtractableTextError || err instanceof AiOutputLimitError
              ? new ApiError(422, err.message)
              : new ApiError(502, friendlyAiError(err));
      }
    } finally {
      if (blobPathname) {
        try {
          await deleteFlashcardSource(blobPathname);
        } catch (err) {
          console.error('Temporary flashcard upload cleanup failed:', err);
        }
      }
    }
    if (responseError) {
      sendApiError(
        res,
        responseError,
        typeof remaining === 'number' ? { tokens: remaining } : undefined
      );
      return true;
    }
    sendJson(res, 200, response);
    return true;
  }

  if (seg[1] === 'card-tutor' && method === 'POST') {
    if (!user) {
      sendError(res, 401, 'Prijavi se.');
      return true;
    }
    await handleCardTutor(req, res, user);
    return true;
  }

  return false;
}
