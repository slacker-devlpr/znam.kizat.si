import { cleanCardInput, cleanText, MAX_DECK_NAME } from '../api/validation.js';

const ACTION_START = '<deck_action>';
const ACTION_END = '</deck_action>';
export const MAX_PROPOSED_CARDS = 30;
const MAX_RETRY_RAW_CHARS = 12000;

export function validateDeckAction(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Predlog za kartice ni veljaven.');
  }
  if (value.type !== 'create_deck' && value.type !== 'add_cards') {
    throw new Error('Vrsta predloga za kartice ni podprta.');
  }
  if (!Array.isArray(value.cards) || value.cards.length === 0 || value.cards.length > MAX_PROPOSED_CARDS) {
    throw new Error(`Predlog mora vsebovati od 1 do ${MAX_PROPOSED_CARDS} kartic.`);
  }

  const cards = value.cards.map((card) => {
    const cleaned = cleanCardInput(card);
    if (!cleaned.front.trim() || !cleaned.back.trim()) {
      throw new Error('Vsaka kartica mora imeti vprašanje in odgovor.');
    }
    return {
      type: cleaned.type,
      front: cleaned.front.trim(),
      back: cleaned.back.trim(),
    };
  });

  if (value.type === 'create_deck') {
    const name = cleanText(value.name, MAX_DECK_NAME).trim();
    if (!name) throw new Error('Nov komplet mora imeti ime.');
    return { type: value.type, name, cards };
  }

  return { type: value.type, cards };
}

export function createDeckActionStreamParser() {
  let mode = 'text';
  let textBuffer = '';
  let actionBuffer = '';
  let actionPayload = '';
  let trailingText = '';
  let parsedAction = null;
  let parsedError = null;
  let actionReported = false;
  let raw = '';

  const consumeAction = (chunk) => {
    actionBuffer += chunk;
    const end = actionBuffer.indexOf(ACTION_END);
    if (end === -1) return { text: '', started: false, action: null, error: null };

    actionPayload = actionBuffer.slice(0, end);
    trailingText = actionBuffer.slice(end + ACTION_END.length);
    actionBuffer = '';
    mode = 'done';
    if (!actionReported) {
      try {
        parsedAction = validateDeckAction(JSON.parse(actionPayload));
        parsedError = null;
      } catch (error) {
        parsedAction = null;
        parsedError = error.message || 'Predloga za kartice ni veljavna.';
      }
      actionReported = true;
    }
    return {
      text: trailingText,
      started: false,
      action: parsedAction,
      error: parsedError,
    };
  };

  return {
    push(delta) {
      raw += delta;
      if (mode === 'done') {
        trailingText += delta;
        return { text: delta, started: false, action: null, error: null };
      }

      if (mode === 'action') return consumeAction(delta);

      textBuffer += delta;
      const start = textBuffer.indexOf(ACTION_START);
      if (start !== -1) {
        const visible = textBuffer.slice(0, start);
        const afterStart = textBuffer.slice(start + ACTION_START.length);
        textBuffer = '';
        mode = 'action';
        const consumed = consumeAction(afterStart);
        return {
          text: visible + consumed.text,
          started: true,
          action: consumed.action,
          error: consumed.error,
        };
      }

      let held = 0;
      const max = Math.min(textBuffer.length, ACTION_START.length - 1);
      for (let length = max; length > 0; length -= 1) {
        if (ACTION_START.startsWith(textBuffer.slice(-length))) {
          held = length;
          break;
        }
      }
      const visible = textBuffer.slice(0, textBuffer.length - held);
      textBuffer = textBuffer.slice(textBuffer.length - held);
      return { text: visible, started: false, action: null, error: null };
    },

    finish() {
      if (mode === 'text') {
        return { text: textBuffer, action: null, error: null, raw };
      }
      if (mode === 'action') {
        return {
          text: '',
          action: null,
          error: 'Predloga za kartice ni bilo mogoče prebrati.',
          raw,
        };
      }

      try {
        return {
          text: '',
          action: validateDeckAction(JSON.parse(actionPayload)),
          error: null,
          raw,
        };
      } catch (error) {
        return {
          text: '',
          action: null,
          error: error.message || 'Predloga za kartice ni veljavna.',
          raw,
        };
      }
    },
  };
}

// Ob neveljavnem predlogu poskusimo model ponovno opozoriti na napako. V vhod
// dodamo njegov prejšnji izpis in uporabniško sporočilo z natančno napako, da
// lahko popravi blok <deck_action>.
export function buildDeckActionRetryInput(messages, rawOutput, error) {
  const detail =
    String(error || '').trim() || 'Predloga za kartice ni bilo mogoče prebrati.';
  const prior = typeof rawOutput === 'string' ? rawOutput.trim() : '';
  const retry = Array.isArray(messages) ? [...messages] : [];
  if (prior) {
    retry.push({
      role: 'assistant',
      text: prior.length > MAX_RETRY_RAW_CHARS ? prior.slice(-MAX_RETRY_RAW_CHARS) : prior,
      image: null,
    });
  }
  retry.push({
    role: 'user',
    text: `Tvoj prejšnji predlog flashcardov ni bil veljaven: ${detail}\nOdgovori znova: najprej dodaj največ dve kratki povedi, nato natanko en veljaven blok <deck_action>...</deck_action> z veljavnim JSON-om; za blokom lahko sledi samo kratek zaključek (največ dve kratki povedi). Uporabi {"type":"create_deck","name":"Ime kompleta","cards":[{"type":"oneway","front":"Vprašanje","back":"Odgovor"}]} ali {"type":"add_cards","cards":[{"type":"oneway","front":"Vprašanje","back":"Odgovor"}]}. Ne dodajaj naslovov, podnaslovov ali seznamov kartic in ne dodajaj drugih blokov.`,
    image: null,
  });
  return retry;
}
