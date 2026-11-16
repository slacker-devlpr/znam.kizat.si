import {
  listMessages,
  addMessage,
} from '../database/db.js';
import {
  rateLimit,
  spendTokens,
  spendTokensForTutorMessage,
  DECK_ACTION_COST,
} from '../accounts/users.js';
import { streamTutor, friendlyAiError } from '../ai/ai.js';
import {
  buildDeckActionRetryInput,
  createDeckActionStreamParser,
} from '../ai/deck-actions.js';
import { createSuggestionsStreamParser } from '../ai/suggestions.js';
import {
  applySecurityHeaders,
  clientIp,
  readJson,
  sendError,
  sendApiError,
} from './http.js';
import { buildAiInput, cleanText, MAX_MESSAGE_TEXT, MAX_IMAGE_CHARS } from './validation.js';
import { RATE } from './rate-limits.js';

// Napaka, ko uporabnik med pripravo predloga flashcardov ostane brez kreditov.
class OutOfTokensError extends Error {
  constructor() {
    super('Zmanjkalo ti je kreditov za ustvarjanje flashcardov. Predlog ni bil pripravljen.');
    this.name = 'OutOfTokensError';
  }
}

const DECK_ACTION_FAILED_MESSAGE =
  'Pri pripravi flashcardov je prišlo do napake. Poskusi znova.';

export async function handleChatMessage(req, res, user, chatId) {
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
  const { message: userMsg } = charged;
  let remaining = charged.remaining;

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

  let assistantText = '';
  let reasoning = '';
  let deckAction = null;
  let deckActionCharged = false;
  let activeAttempt = null;

  // En prehod modela: pretočno pisanje, zaznava predloga kartic in obračun
  // dodatnega kredita takoj, ko model začne pisati blok <deck_action>. Isti
  // odgovor na koncu vsebuje še blok <suggestions> s predlaganima vprašanjema;
  // ta blok se iz toka odstrani in uporabniku ni nikoli izpisan.
  const runAttempt = async (attemptMessages) => {
    const attempt = {
      text: '',
      reasoning: '',
      action: null,
      error: null,
      raw: '',
      suggestions: [],
    };
    activeAttempt = attempt;
    const actionParser = createDeckActionStreamParser();
    const suggestionsParser = createSuggestionsStreamParser();

    const handleParsed = async (parsed) => {
      if (parsed.started) {
        if (!deckActionCharged) {
          try {
            remaining = await spendTokens(user.id, DECK_ACTION_COST);
          } catch (err) {
            if (err?.status === 402) throw new OutOfTokensError();
            throw err;
          }
          deckActionCharged = true;
          write({ type: 'tokens', tokens: remaining });
        }
        write({ type: 'deck_action_start' });
      }
      if (parsed.text) {
        attempt.text += parsed.text;
        write({ type: 'text', delta: parsed.text });
      }
    };

    for await (const chunk of streamTutor(attemptMessages)) {
      if (chunk.type === 'reasoning') {
        attempt.reasoning += chunk.delta;
        write({ type: 'reasoning', delta: chunk.delta });
        continue;
      }
      if (chunk.type !== 'text') continue;

      const withoutSuggestions = suggestionsParser.push(chunk.delta);
      await handleParsed(actionParser.push(withoutSuggestions.text));
    }

    // Zadržano besedilo (npr. delna značka) ob koncu pošljemo naprej, šele
    // nato zaključimo parser predloga kartic.
    const suggestionResult = suggestionsParser.finish();
    await handleParsed(actionParser.push(suggestionResult.text));

    const parsed = actionParser.finish();
    if (parsed.text) {
      attempt.text += parsed.text;
      write({ type: 'text', delta: parsed.text });
    }
    attempt.action = parsed.action;
    attempt.error = parsed.error;
    attempt.raw = parsed.raw;
    attempt.suggestions = suggestionResult.suggestions;
    return attempt;
  };

  try {
    const first = await runAttempt(aiMessages);
    assistantText = first.text;
    reasoning = first.reasoning;
    deckAction = first.action;
    let suggestions = first.suggestions;

    if (first.error) {
      // Predlog kartic je bil neveljaven: počistimo prikazani odgovor in model
      // enkrat ponovno vprašamo z natančno napako.
      write({ type: 'retry' });
      const retry = await runAttempt(
        buildDeckActionRetryInput(aiMessages, first.raw, first.error)
      );
      assistantText = retry.text;
      reasoning = retry.reasoning;
      deckAction = retry.action;
      suggestions = retry.suggestions;
      if (!retry.action) {
        const failure = `\n\n${DECK_ACTION_FAILED_MESSAGE}`;
        assistantText += failure;
        write({ type: 'text', delta: failure });
      }
    }

    if (deckAction) write({ type: 'deck_action', action: deckAction });
    const assistantMsg = await addMessage(user.id, chatId, {
      role: 'assistant',
      text: assistantText,
      reasoning,
      deckAction,
    });

    // Predlogi so že del tega odgovora; ob predlogu kartic jih izpustimo, ker
    // uporabnik najprej potrdi ali zavrne predlog. Brez kreditov bi bila gumba
    // neuporabna, zato jih takrat ne prikažemo.
    if (!deckAction && remaining > 0 && suggestions.length > 0) {
      write({ type: 'suggestions', suggestions });
    }

    write({
      type: 'done',
      tokens: remaining,
      userMessage: userMsg,
      assistantMessageId: assistantMsg.id,
      deckAction,
    });
  } catch (err) {
    assistantText = activeAttempt ? activeAttempt.text : assistantText;
    reasoning = activeAttempt ? activeAttempt.reasoning : reasoning;

    if (err instanceof OutOfTokensError) {
      // Predlog kartic prekinemo, shranimo delni odgovor z obrazložitvijo in
      // odjemalcu sporočimo, da je zmanjkalo kreditov (prikaže opozorilo).
      assistantText = assistantText
        ? `${assistantText}\n\n${err.message}`
        : err.message;
      await addMessage(user.id, chatId, {
        role: 'assistant',
        text: assistantText,
        reasoning,
      }).catch(() => {});
      write({
        type: 'error',
        message: err.message,
        code: 'out_of_tokens',
        tokens: remaining,
      });
    } else {
      if (assistantText) {
        await addMessage(user.id, chatId, {
          role: 'assistant',
          text: assistantText,
          reasoning,
        }).catch(() => {});
      }
      write({ type: 'error', message: friendlyAiError(err), tokens: remaining });
    }
  }
  res.end();
}

