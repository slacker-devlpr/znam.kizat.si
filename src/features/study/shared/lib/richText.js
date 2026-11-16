// Pomožne funkcije za izris besedila kartic z Markdownom in LaTeXom.
// Pogledi kartic (predogled, seznam, vadba) morajo skriti odgovor kartice
// »dopolni«, ne da bi pri tem polomili Markdown ali matematične izraze.
import { normalizeCloze } from '../../../../../shared/cloze.js';

// Oznaka, s katero v besedilu zamenjamo skriti odgovor. V Markdownu je
// zapisana kot inline koda, zato jo parser ohrani kot samostojno vozlišče.
export const CLOZE_TOKEN = '\uE000znam-cloze\uE000';

function isEscaped(text, index) {
  let slashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === '\\'; i -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function findUnescaped(text, needle, from) {
  for (let i = from; i <= text.length - needle.length; i += 1) {
    if (text.startsWith(needle, i) && !isEscaped(text, i)) return i;
  }
  return -1;
}

// Poišče matematični ali kodni odsek, v katerem leži odgovor. Če bi odgovor
// zamenjali kar na mestu, bi lahko pretrgali $...$ ali `...`.
function findProtectedSpan(text, index) {
  let i = 0;
  while (i < text.length) {
    if (text[i] === '`' && !isEscaped(text, i)) {
      const end = findUnescaped(text, '`', i + 1);
      if (end === -1) return null;
      if (index >= i && index < end + 1) {
        return { type: 'code', start: i, end: end + 1 };
      }
      i = end + 1;
      continue;
    }

    if (text[i] === '$' && !isEscaped(text, i)) {
      const delimiter = text[i + 1] === '$' ? '$$' : '$';
      const end = findUnescaped(text, delimiter, i + delimiter.length);
      if (end === -1) {
        i += delimiter.length;
        continue;
      }
      if (index >= i && index < end + delimiter.length) {
        return { type: 'math', start: i, end: end + delimiter.length, delimiter };
      }
      i = end + delimiter.length;
      continue;
    }

    i += 1;
  }
  return null;
}

function balancedBraces(value) {
  let depth = 0;
  for (const char of value) {
    if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

// Odgovor znotraj matematičnega izraza poudarimo z \boxed{...}, kadar je to
// varno. Sicer raje pokažemo celoten izraz, kot da bi pokvarili LaTeX.
function boxAnswer(text, answer, index, span) {
  if (
    !balancedBraces(answer) ||
    answer.includes('\\begin{') ||
    answer.includes('&') ||
    answer.includes('\\\\')
  ) {
    return text;
  }

  const { start, end, delimiter } = span;
  const innerStart = start + delimiter.length;
  const innerEnd = end - delimiter.length;

  if (index === start && index + answer.length === end) {
    const inner = text.slice(innerStart, innerEnd);
    return `${text.slice(0, start)}${delimiter}\\boxed{${inner}}${delimiter}${text.slice(end)}`;
  }

  if (index >= innerStart && index + answer.length <= innerEnd) {
    return `${text.slice(0, index)}\\boxed{${answer}}${text.slice(index + answer.length)}`;
  }

  return text;
}

// Vrne true, kadar besedilo vsebuje vsaj en popoln, neprazen matematični izraz
// ($...$ ali $$...$$). Ubežna poševnica pred $ pomeni dobesedni znak, zato
// takšnega zapisa ne štejemo za LaTeX.
export function hasMathExpression(text) {
  if (typeof text !== 'string' || !text.includes('$')) return false;

  let index = 0;
  while (index < text.length) {
    const start = findUnescaped(text, '$', index);
    if (start === -1) return false;

    const delimiter = text[start + 1] === '$' ? '$$' : '$';
    const end = findUnescaped(text, delimiter, start + delimiter.length);
    if (end === -1) return false;
    if (text.slice(start + delimiter.length, end).trim() !== '') return true;

    index = end + delimiter.length;
  }
  return false;
}

// Vzorec Markdowna, ki ga uporabnik dejansko vidi kot oblikovanje. Navadno
// besedilo (npr. »2 * 3« ali »ime_datoteke«) ne sme sprožiti namiga.
const MARKDOWN_PATTERNS = [
  /(^|[^\w])\*\*(?!\s)[^*\n]*[^\s*]\*\*/, // **pomembno**
  /(^|[^\w])__(?!\s)[^_\n]*[^\s_]__/, // __pomembno__
  /(^|[^\w])\*(?!\s)[^*\n]*[^\s*]\*/, // *poševno*
  /(^|[^\w])_(?!\s)[^_\n]*[^\s_]_/, // _poševno_
  /~~(?!\s)[^~\n]*[^\s~]~~/, // ~~prečrtano~~
  /`[^`\n]+`/, // `koda`
  /```/, // ``` blok kode
  /!?\[[^\]\n]+\]\([^)\n]+\)/, // [povezava](naslov) in ![slika](naslov)
  /(^|\n)\s{0,3}#{1,6}\s+\S/, // naslov
  /(^|\n)\s{0,3}(?:[-*+]|\d+[.)])\s+\S/, // seznam
  /(^|\n)\s{0,3}>\s+\S/, // citat
  /(^|\n)[^\n|]*\|[^\n|]*:?-{3,}:?[^\n|]*\|[^\n]*/, // vrstica tabele z ločilom
];

// Vrne true, kadar besedilo vsebuje Markdown ali LaTeX. Uporabimo ga za namig
// v obrazcu kartice, da se ta prikaže le, ko je oblikovanje res prisotno.
export function hasRichFormatting(text) {
  if (typeof text !== 'string' || text.trim() === '') return false;
  if (hasMathExpression(text)) return true;
  return MARKDOWN_PATTERNS.some((pattern) => pattern.test(text));
}

// Vrne besedilo pripravljeno za <Markdown cloze={...}>. Ko je `reveal` false,
// odgovor nadomesti oznaka CLOZE_TOKEN; ko je true, ostane viden (znotraj
// LaTeXa ovit v \boxed), pogled pa ga lahko poudari.
export function buildClozeMarkdown(sentence, answer, reveal = false) {
  const { front, back } = normalizeCloze(sentence, answer);
  if (!front) return { text: '', answer: back };
  if (!back) return { text: front, answer: '' };

  const index = front.indexOf(back);
  if (index === -1) {
    return { text: front.replace(/\{\{([^{}]*)\}\}/g, '$1'), answer: back };
  }

  const span = findProtectedSpan(front, index);
  if (span && index + back.length <= span.end) {
    if (reveal) {
      if (span.type === 'code') return { text: front, answer: back };
      return { text: boxAnswer(front, back, index, span), answer: back };
    }

    return {
      text: `${front.slice(0, span.start)}\`${CLOZE_TOKEN}\`${front.slice(span.end)}`,
      answer: back,
    };
  }

  return {
    text: `${front.slice(0, index)}\`${CLOZE_TOKEN}\`${front.slice(index + back.length)}`,
    answer: back,
  };
}
