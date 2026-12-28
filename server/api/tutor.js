import {
  listMessages,
  completeAssistantMessage,
  renameChatIfUnchanged,
} from '../database/db.js';
import {
  rateLimit,
  spendTokensForTutorMessage,
} from '../accounts/users.js';
import { streamTutor, friendlyAiError, generateChatTitle } from '../ai/ai.js';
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

const DECK_ACTION_FAILED_MESSAGE =
  'Pri pripravi flashcardov je prišlo do napake. Poskusi znova.';
const SEARCH_FAILED_MESSAGE =
  'Nekaterih spletnih virov ni bilo mogoče pridobiti. Preveri pomembne informacije.';
const SEARCH_TRUNCATED_MESSAGE =
  'Odgovor je bil odrezan zaradi omejitve dolžine. Poskusi z krajšim vprašanjem.';

export function extractCitations(annotations) {
  const citations = [];
  const seen = new Set();
  for (const annotation of Array.isArray(annotations) ? annotations : []) {
    if (annotation?.type !== 'url_citation') continue;
    const source = annotation.url_citation;
    if (typeof source?.url !== 'string' || source.url.length > 8192) continue;
    let url;
    try {
      url = new URL(source.url);
    } catch {
      continue;
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
    if (seen.has(url.href)) continue;
    seen.add(url.href);
    citations.push({
      url: url.href,
      title: typeof source.title === 'string' && source.title.trim()
        ? source.title.trim().slice(0, 300)
        : url.hostname,
    });
  }
  return citations;
}

export async function handleChatMessage(req, res, user, chatId) {
  // Leave time to persist an interrupted answer before the deployment's
  // 60-second request limit terminates the function.
  const signal = AbortSignal.timeout(50_000);
  await rateLimit(`ai:tutor:user:${user.id}`, RATE.tutorUser);
  await rateLimit(`ai:tutor:ip:${clientIp(req)}`, RATE.tutorIp);
  const body = await readJson(req);
  if (body.suggestionsEnabled !== undefined && typeof body.suggestionsEnabled !== 'boolean') {
    return sendError(res, 400, 'Neveljavna nastavitev predlogov.');
  }
  const suggestionsEnabled = body.suggestionsEnabled !== false;
  const text = cleanText(body.text, MAX_MESSAGE_TEXT);
  const image =
    typeof body.image === 'string' && body.image.startsWith('data:image/')
      ? body.image.slice(0, MAX_IMAGE_CHARS)
      : null;
  if (
    body.editMessageId !== undefined &&
    (typeof body.editMessageId !== 'string' ||
      body.editMessageId.trim() === '' ||
      body.editMessageId.length > 128)
  ) {
    return sendError(res, 400, 'Sporočila ni mogoče urediti.');
  }
  const editMessageId = body.editMessageId || null;
  if (
    body.regenerateMessageId !== undefined &&
    (typeof body.regenerateMessageId !== 'string' ||
      body.regenerateMessageId.trim() === '' ||
      body.regenerateMessageId.length > 128 ||
      editMessageId)
  ) {
    return sendError(res, 400, 'Odgovora ni mogoče ponovno ustvariti.');
  }
  const regenerateMessageId = body.regenerateMessageId || null;
  if (!regenerateMessageId && !text && !image) {
    return sendError(res, 400, 'Sporočilo je prazno.');
  }

  let charged;
  try {
    charged = await spendTokensForTutorMessage(
      user.id,
      chatId,
      { role: 'user', text, image },
      editMessageId,
      regenerateMessageId
    );
  } catch (err) {
    return sendApiError(res, err);
  }
  if (!charged) return sendError(res, 404, 'Pogovor ne obstaja.');
  const { message: userMsg, assistantMessage: pendingAssistant } = charged;
  let remaining = charged.remaining;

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

  write({
    type: 'tokens',
    tokens: remaining,
    userMessage: userMsg,
    assistantMessageId: pendingAssistant.id,
  });

  let assistantText = '';
  let reasoning = '';
  let deckAction = null;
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
      citations: [],
      serverToolCalls: null,
      searched: false,
      searchFailed: false,
      truncated: false,
    };
    activeAttempt = attempt;
    const actionParser = createDeckActionStreamParser();
    const suggestionsParser = createSuggestionsStreamParser();

    const handleParsed = async (parsed) => {
      if (parsed.started) {
        write({ type: 'deck_action_start' });
      }
      if (parsed.action && !attempt.action) {
        attempt.action = parsed.action;
        write({ type: 'deck_action', action: parsed.action });
      }
      if (parsed.text) {
        attempt.text += parsed.text;
        write({ type: 'text', delta: parsed.text });
      }
    };

    for await (const chunk of streamTutor(attemptMessages, { suggestionsEnabled, signal })) {
      if (chunk.type === 'reasoning') {
        attempt.reasoning += chunk.delta;
        write({ type: 'reasoning', delta: chunk.delta });
        continue;
      }
      if (chunk.type === 'search_status') {
        write({ type: 'search_status', active: chunk.active });
        continue;
      }
      if (chunk.type === 'search_error') {
        attempt.searchFailed = true;
        continue;
      }
      if (chunk.type === 'search_truncated') {
        attempt.truncated = true;
        continue;
      }
      if (chunk.type === 'search_result') {
        attempt.citations = extractCitations(chunk.annotations);
        attempt.searched = chunk.searched;
        attempt.serverToolCalls = Array.isArray(chunk.serverToolCalls) ? chunk.serverToolCalls : null;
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
    const history = await listMessages(user.id, chatId);
    const aiMessages = buildAiInput(history);
    const first = await runAttempt(aiMessages);
    assistantText = first.text;
    reasoning = first.reasoning;
    deckAction = first.action;
    let suggestions = first.suggestions;
    let citations = first.citations;
    let serverToolCalls = first.serverToolCalls;
    let searched = first.searched;
    let searchFailed = first.searchFailed;
    let truncated = first.truncated;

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
      truncated = truncated || retry.truncated;
      citations = retry.citations;
      serverToolCalls = retry.serverToolCalls;
      searched = retry.searched;
      searchFailed = retry.searchFailed;
      if (!retry.action) {
        const failure = `\n\n${DECK_ACTION_FAILED_MESSAGE}`;
        assistantText += failure;
        write({ type: 'text', delta: failure });
      }
    }

    if (truncated) {
      const warning = `\n\n*${SEARCH_TRUNCATED_MESSAGE}*`;
      assistantText += warning;
      write({ type: 'text', delta: warning });
    }
    if (searchFailed) {
      const warning = `\n\n*${SEARCH_FAILED_MESSAGE}*`;
      assistantText += warning;
      write({ type: 'text', delta: warning });
    }
    if (deckAction) write({ type: 'deck_action', action: deckAction });
    if (citations.length || searched) write({ type: 'citations', citations, searched });
    const savedSuggestions = suggestionsEnabled && !deckAction && remaining > 0 ? suggestions : [];
    const assistantMsg = await completeAssistantMessage(
      user.id,
      chatId,
      pendingAssistant.id,
      {
        role: 'assistant',
        text: assistantText,
        reasoning,
        deckAction,
        suggestions: savedSuggestions,
        citations,
        serverToolCalls,
      }
    );
    if (!assistantMsg) throw new Error('Odgovora ni bilo mogoče shraniti. Poskusi znova.');

    let generatedTitle;
    if (charged.firstMessage && assistantText.trim() && !signal.aborted) {
      try {
        const title = await generateChatTitle(
          `Vprašanje: ${userMsg.text.slice(0, 1500)}\nOdgovor: ${assistantText.slice(0, 300)}`,
          AbortSignal.any([signal, AbortSignal.timeout(5000)])
        );
        const renamed = await renameChatIfUnchanged(user.id, chatId, title, 'Nov pogovor');
        generatedTitle = renamed?.title;
      } catch {
        // The answer remains available if title generation fails.
      }
    }

    // Predlogi so že del tega odgovora; ob predlogu kartic jih izpustimo, ker
    // uporabnik najprej potrdi ali zavrne predlog. Brez kreditov bi bila gumba
    // neuporabna, zato jih takrat ne prikažemo.
    if (savedSuggestions.length > 0) {
      write({ type: 'suggestions', suggestions: savedSuggestions });
    }

    write({
      type: 'done',
      tokens: remaining,
      userMessage: userMsg,
      assistantMessageId: assistantMsg.id,
      assistantMessage: assistantMsg,
      deckAction,
      title: generatedTitle,
    });
  } catch (err) {
    assistantText = activeAttempt ? activeAttempt.text : assistantText;
    reasoning = activeAttempt ? activeAttempt.reasoning : reasoning;
    const errorMessage = signal.aborted
      ? 'Odgovor je trajal predolgo in je bil prekinjen. Poskusi znova.'
      : friendlyAiError(err);
    assistantText += `${assistantText ? '\n\n' : ''}*${errorMessage}*`;

    await completeAssistantMessage(
      user.id,
      chatId,
      pendingAssistant.id,
      {
        role: 'assistant',
        text: assistantText,
        reasoning,
      }
    ).catch((saveError) => console.error('Unable to save failed tutor response.', saveError));
    write({ type: 'error', message: errorMessage, tokens: remaining });
  }
  res.end();
}

