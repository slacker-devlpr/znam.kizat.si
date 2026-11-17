// Varen izvlek flashcardov iz izpisa modela.
// Model pri LaTeXu pogosto vrne JSON, ki ni strogo veljaven: enojne poševnice
// (\alpha, \frac), dobesedne prelome vrstic znotraj nizov, vejice pred
// zaklepajem ali dodatna polja. Tu tak izpis popravimo, preden ga damo v
// JSON.parse, namesto da bi zaradi ene kartice zavrgli cel odgovor.
import { normalizeCloze } from '../../shared/cloze.js';

const INVALID = 'Prišlo je do napake. Poskusi znova.';
const MAX_JSON_CANDIDATES = 6;

// Ubežna zaporedja, ki jih JSON pozna. "u" obravnavamo posebej, ker mora imeti
// štiri šestnajstiške števke; sicer bi \underline postal neveljaven zapis.
const JSON_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't']);

// Znaki, ki v besedilu kartice nikoli niso namerni: \b, \f in \r v LaTeXu
// pomenijo \begin, \frac oziroma \right, v JSON-u pa so to kontrolni znaki.
// Ubežni znak požre tudi črko ukaza, zato jo je treba pri obnovi vrniti.
// Tabulator in prelom vrstice sta lahko namerna, zato ju obnovimo le, kadar
// jima sledi nedvoumen začetek ukaza (\text, \times, \neq ...).
const LATEX_AFTER_TAB =
  /\t(?=ext[{\s(\[]|imes|heta|au(?![a-zA-Zčšžćđ])|riangle|ilde|frac|herefore|o(?![a-zA-Zčšžćđ])|an(?:h)?(?![a-zA-Zčšžćđ])|op(?![a-zA-Zčšžćđ]))/g;
const LATEX_AFTER_NEWLINE =
  /\n(?=(?:eq|e|otin|ot|u|abla|atural|eg|exists|geq|gtr|i|ni|parallel|prec|preceq|rightarrow|Rightarrow|subseteq?|sim|simeq|supseteq?|triangleleft|triangleright|vdash|Vdash|warrow|wedge|wr|olimits|ewline)(?![a-zA-Zčšžćđ]))/g;

function restoreLatex(value) {
  return value
    .replace(/\u0008/g, '\\b')
    .replace(/\u000c/g, '\\f')
    .replace(/\u000d/g, '\\r')
    .replace(LATEX_AFTER_TAB, '\\t')
    .replace(LATEX_AFTER_NEWLINE, '\\n');
}

// Vrne prvi uravnotežen odsek, ki se začne z { ali [ na danem mestu. Nizi so
// preskočeni, zato oklepaji v LaTeXu (npr. \frac{a}{b}) ne motijo štetja.
function balancedSpan(text, start) {
  const open = text[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

// Model včasih pred ali za JSON-om doda še besedilo. Preizkusimo prve kandidate
// za začetek objekta oziroma seznama, namesto da bi se zanašali na prvi "[" in
// zadnji "]", ki ju lahko prestrežejo oklepaji v dodatnih poljih.
function collectJsonCandidates(text) {
  const candidates = [];
  for (let i = 0; i < text.length && candidates.length < MAX_JSON_CANDIDATES; i += 1) {
    const ch = text[i];
    if (ch !== '{' && ch !== '[') continue;
    const span = balancedSpan(text, i);
    if (span) candidates.push(span);
  }
  return candidates;
}

// Popravi pogoste napake modela, da JSON.parse ne odpove zaradi ene same
// kartice: dobesedne kontrolne znake ubeži, neveljavne ubežne poševnice
// podvoji, vejice pred zaklepajem pa odstrani.
export function repairJson(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (!inString) {
      if (ch === '"') {
        inString = true;
        out += ch;
        continue;
      }
      if (ch === ',') {
        let j = i + 1;
        while (j < text.length && /\s/.test(text[j])) j += 1;
        if (text[j] === ']' || text[j] === '}') continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      continue;
    }

    if (ch !== '\\') {
      const code = ch.charCodeAt(0);
      if (code < 0x20) {
        if (ch === '\n') out += '\\n';
        else if (ch === '\r') {
          // CRLF štejemo kot en sam prelom vrstice.
          if (text[i + 1] !== '\n') out += '\\n';
        } else if (ch === '\t') out += '\\t';
        else out += `\\u${code.toString(16).padStart(4, '0')}`;
        continue;
      }
      out += ch;
      continue;
    }

    const next = text[i + 1];
    if (next === undefined) {
      out += '\\\\';
      continue;
    }
    const validUnicode = next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6));
    if (JSON_ESCAPES.has(next) || validUnicode) {
      out += ch + next;
      i += 1;
      continue;
    }
    // LaTeXova poševnica (npr. \alpha) ni veljavno ubežno zaporedje.
    out += '\\\\';
  }
  return out;
}

const PARSE_FAILED = Symbol('parse-failed');

function parseJsonCandidate(candidate) {
  try {
    return JSON.parse(candidate);
  } catch {
    /* poskusimo še s popravljenim izpisom */
  }
  try {
    return JSON.parse(repairJson(candidate));
  } catch {
    return PARSE_FAILED;
  }
}

function normalizeCards(list) {
  return list
    .map((c) => {
      const type = ['twoway', 'cloze'].includes(c?.type) ? c.type : 'oneway';
      let front = restoreLatex(String(c && c.front != null ? c.front : '')).trim();
      let back = restoreLatex(String(c && c.back != null ? c.back : '')).trim();
      if (type === 'cloze') ({ front, back } = normalizeCloze(front, back));
      if (!front || !back) return null;
      // Če odgovora tudi po normalizaciji ni mogoče najti natanko enkrat
      // (pogosto pri LaTeXu), kartice ne zavržemo tiho. Vsebino ohranimo kot
      // enosmerno kartico, uporabnik pa jo lahko v pregledu uredi.
      if (type === 'cloze' && front.split(back).length !== 2) {
        return { front, back, type: 'oneway' };
      }
      return { front, back, type };
    })
    .filter(Boolean);
}

// Iz besedila modela varno izlušči seznam flashcardov.
// Ob neveljavnem izpisu modela vrnemo enotno, uporabniku prijazno sporočilo.
export function parseCardsJson(text) {
  if (typeof text !== 'string') throw new Error(INVALID);

  const cleaned = text
    .trim()
    .replace(/^```[a-zA-Z]*\s*/, '')
    .replace(/\s*```$/, '');

  for (const candidate of collectJsonCandidates(cleaned)) {
    const parsed = parseJsonCandidate(candidate);
    if (parsed === PARSE_FAILED) continue;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && Array.isArray(parsed.cards)
        ? parsed.cards
        : null;
    if (!list) continue;
    return normalizeCards(list);
  }

  throw new Error(INVALID);
}

// Ob neveljavnem izpisu model ponovno opozorimo na napako. V vhod dodamo
// njegov prejšnji izpis in natančno napako, da lahko odgovor popravi.
const MAX_RETRY_RAW_CHARS = 8000;

export function buildCardsRetryInput(messages, rawOutput, error) {
  const detail = String(error || '').trim() || INVALID;
  const raw = typeof rawOutput === 'string' ? rawOutput.trim() : '';
  const retry = Array.isArray(messages) ? [...messages] : [];
  if (raw) {
    retry.push({
      role: 'assistant',
      content: raw.length > MAX_RETRY_RAW_CHARS ? raw.slice(0, MAX_RETRY_RAW_CHARS) : raw,
    });
  }
  retry.push({
    role: 'user',
    content: `Tvoj prejšnji odgovor ni bil veljaven JSON za flashcarde: ${detail}\nOdgovori znova in vrni samo veljaven JSON objekt z veljavnim seznamom kartic v polju "cards". Vsak "front" in "back" naj bo en niz v eni vrstici; prelome zapiši kot \\n, vsako poševnico v LaTeXu pa podvoji (npr. \\\\frac{1}{2}). Ne dodajaj drugih polj.`,
  });
  return retry;
}
