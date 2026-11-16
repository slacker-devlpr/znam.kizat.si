// Predlagana nadaljevalna vprašanja vrne isti odgovor modela kot poseben blok
// <suggestions>...</suggestions>. Parser blok odstrani iz toka besedila (da se
// uporabniku ne izpiše) in iz njega izlušči največ dve kratki vprašanji.
const SUGGESTIONS_START = '<suggestions>';
const SUGGESTIONS_END = '</suggestions>';
const MAX_SUGGESTION_CHARS = 80;
const MAX_BLOCK_CHARS = 4000;

export const MAX_SUGGESTED_REPLIES = 2;

// Iz vsebine bloka varno izlušči kratka vprašanja. Neveljaven izpis vrne prazen
// seznam — predlogi niso obvezni in ne smejo vplivati na odgovor.
export function parseSuggestionsJson(raw, max = MAX_SUGGESTED_REPLIES) {
  if (typeof raw !== 'string') return [];

  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return [];
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.suggestions)
      ? parsed.suggestions
      : [];

  const suggestions = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const text = item
      .replace(/^["'„“»]+|["'“”«]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_SUGGESTION_CHARS);
    if (!text) continue;
    // Podvojenih predlogov ne prikazujemo dvakrat.
    if (suggestions.some((suggestion) => suggestion.toLowerCase() === text.toLowerCase())) {
      continue;
    }
    suggestions.push(text);
    if (suggestions.length >= max) break;
  }
  return suggestions;
}

// Pretočni parser, ki sproti odstranjuje blok <suggestions> iz besedila.
// Delne značke na robu koščka zadrži, da se blok ne izpiše niti takrat, ko je
// razdeljen med več pretočnih koščkov.
export function createSuggestionsStreamParser() {
  let mode = 'text';
  let textBuffer = '';
  let payload = '';

  const consumeBlock = (chunk) => {
    payload = (payload + chunk).slice(0, MAX_BLOCK_CHARS);
    const end = payload.indexOf(SUGGESTIONS_END);
    if (end === -1) return '';
    const json = payload.slice(0, end);
    const trailing = payload.slice(end + SUGGESTIONS_END.length);
    payload = json;
    mode = 'done';
    return trailing;
  };

  const partialStartLength = (buffer) => {
    const max = Math.min(buffer.length, SUGGESTIONS_START.length - 1);
    for (let length = max; length > 0; length -= 1) {
      if (SUGGESTIONS_START.startsWith(buffer.slice(-length))) return length;
    }
    return 0;
  };

  return {
    push(delta) {
      if (mode === 'done') return { text: delta };
      if (mode === 'block') return { text: consumeBlock(delta) };

      textBuffer += delta;
      const start = textBuffer.indexOf(SUGGESTIONS_START);
      if (start !== -1) {
        const visible = textBuffer.slice(0, start);
        const rest = textBuffer.slice(start + SUGGESTIONS_START.length);
        textBuffer = '';
        mode = 'block';
        return { text: visible + consumeBlock(rest) };
      }

      const held = partialStartLength(textBuffer);
      const visible = textBuffer.slice(0, textBuffer.length - held);
      textBuffer = textBuffer.slice(textBuffer.length - held);
      return { text: visible };
    },

    finish() {
      if (mode === 'text') {
        const text = textBuffer;
        textBuffer = '';
        return { text, suggestions: [] };
      }
      if (mode === 'block') {
        // Nedokončan blok ne sme uiti v pogovor; predlogov ne ponudimo.
        textBuffer = '';
        mode = 'done';
        return { text: '', suggestions: [] };
      }
      return { text: '', suggestions: parseSuggestionsJson(payload) };
    },
  };
}
