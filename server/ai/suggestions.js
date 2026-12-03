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
function createTaggedSuggestionsParser() {
  let mode = 'text';
  let textBuffer = '';
  let payload = '';

  const consumeBlock = (chunk) => {
    const combined = payload + chunk;
    const end = combined.indexOf(SUGGESTIONS_END);
    if (end === -1) {
      // Keep enough of the suffix to recognize an end tag even after an
      // oversized payload, without retaining unbounded model output.
      payload = combined.length <= MAX_BLOCK_CHARS
        ? combined
        : combined.slice(0, MAX_BLOCK_CHARS) + combined.slice(-SUGGESTIONS_END.length);
      return '';
    }
    const json = combined.slice(0, end);
    const trailing = combined.slice(end + SUGGESTIONS_END.length);
    payload = json.length <= MAX_BLOCK_CHARS ? json : '';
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

// Hold only possible JSON fences; normal prose and other code blocks still
// stream immediately. A bare array is treated as suggestions only at the end
// of an explanation and only when it contains two short questions.
export function createSuggestionsStreamParser() {
  const tagged = createTaggedSuggestionsParser();
  let mode = 'line';
  let probe = '';
  let candidate = '';
  let otherFence = false;
  let hasVisibleText = false;

  const emit = (text) => {
    if (text.trim()) hasVisibleText = true;
    return tagged.push(text).text;
  };
  const openingPrefix = (text) => /^ {0,3}`{0,3}(?:[a-zA-Z]*[ \t]*\r?)?$/.test(text);
  const closeFence = (text) => /(?:^|\n) {0,3}`{3}[ \t]*\r?\n$/.test(text);

  return {
    push(delta) {
      let output = '';
      for (const char of delta) {
        if (mode === 'candidate' || mode === 'closed') {
          if (mode === 'closed' && !/\s/.test(char)) {
            output += emit(candidate);
            candidate = '';
            mode = 'line';
          } else {
            candidate += char;
            if (mode === 'candidate' && closeFence(candidate)) mode = 'closed';
            if (candidate.length > MAX_BLOCK_CHARS) {
              output += emit(candidate);
              candidate = '';
              otherFence = mode === 'candidate';
              mode = 'line';
            }
            continue;
          }
        }

        if (mode === 'ordinary') {
          output += emit(char);
          if (char === '\n') mode = 'line';
          continue;
        }

        probe += char;
        if (char === '\n') {
          const fence = /^ {0,3}`{3}([^`\r\n]*)\r?\n$/.exec(probe);
          if (fence && otherFence && !fence[1].trim()) {
            otherFence = false;
            output += emit(probe);
          } else if (fence && !otherFence) {
            if (/^(?:json)?[ \t]*$/i.test(fence[1])) {
              candidate = probe;
              mode = 'candidate';
            } else {
              otherFence = true;
              output += emit(probe);
            }
          } else {
            output += emit(probe);
          }
          probe = '';
        } else if (!openingPrefix(probe)) {
          output += emit(probe);
          probe = '';
          mode = 'ordinary';
        }
      }
      return { text: output };
    },
    finish() {
      let text = '';
      let suggestions = [];
      if (candidate) {
        const match = /^ {0,3}`{3}(?:json)?[ \t]*\r?\n([\s\S]*?)\n {0,3}`{3}[ \t]*(?:\r?\n)?\s*$/i.exec(candidate);
        const body = match?.[1].trim();
        const taggedBlock = body?.match(/^<suggestions>\s*([\s\S]*?)\s*<\/suggestions>$/);
        if (taggedBlock) {
          suggestions = parseSuggestionsJson(taggedBlock[1]);
        } else if (hasVisibleText && body?.startsWith('[')) {
          try {
            const list = JSON.parse(body);
            if (Array.isArray(list) && list.length === 2 && list.every(
              (item) => typeof item === 'string' && item.trim().length <= MAX_SUGGESTION_CHARS && item.trim().endsWith('?')
            )) suggestions = parseSuggestionsJson(body);
          } catch {
            // It is ordinary code, not a valid suggestions array.
          }
        }
        if (!suggestions.length && !taggedBlock) text += emit(candidate);
      }
      if (probe) text += emit(probe);
      const result = tagged.finish();
      return { text: text + result.text, suggestions: result.suggestions.length ? result.suggestions : suggestions };
    },
  };
}
