// Pomoč tutorja pri posamezni flashcard med vadbo. Pogovor se NE shranjuje:
// v bazi ne nastanejo nove pogovorne vrstice, odjemalec pa s pošiljanjem
// celotne zgodovine uporablja brezstanjno (stateless) končno točko.
import { rateLimit, spendTokens, TUTOR_COST } from '../accounts/users.js';
import { streamCardTutor, friendlyAiError } from '../ai/ai.js';
import {
  applySecurityHeaders,
  clientIp,
  readJson,
  sendApiError,
  sendError,
} from './http.js';
import { cleanCardTutorContext, cleanCardTutorHistory } from './validation.js';
import { RATE } from './rate-limits.js';

export async function handleCardTutor(req, res, user) {
  await rateLimit(`ai:tutor:user:${user.id}`, RATE.tutorUser);
  await rateLimit(`ai:tutor:ip:${clientIp(req)}`, RATE.tutorIp);

  const body = await readJson(req);
  const context = cleanCardTutorContext(body.card);
  if (!context) return sendError(res, 400, 'Manjka kontekst kartice.');

  const messages = cleanCardTutorHistory(body.messages);
  if (messages.length === 0) {
    return sendError(res, 400, 'Sporočilo je prazno.');
  }
  if (messages[messages.length - 1].role !== 'user') {
    return sendError(res, 400, 'Zadnje sporočilo mora biti vprašanje.');
  }

  // Vsak odgovor stane 1 kredit; brez dovolj kreditov se odgovor ne ustvari.
  let remaining;
  try {
    remaining = await spendTokens(user.id, TUTOR_COST);
  } catch (err) {
    return sendApiError(res, err);
  }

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

  try {
    for await (const chunk of streamCardTutor(context, messages)) {
      write({ type: chunk.type, delta: chunk.delta });
    }
    write({ type: 'done', tokens: remaining });
  } catch (err) {
    write({ type: 'error', message: friendlyAiError(err), tokens: remaining });
  }
  res.end();
}
