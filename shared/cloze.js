// Kartica tipa »dopolni« v podatkih hrani celoten stavek in odgovor, ki je
// njegov del. Vrzel nariše vmesnik sam, zato v stavku ne sme biti oznak tipa
// {{delam}}, {{c1::delam}} ali praznih vrzeli ({{_____}}, ___, [...]). Modeli
// jih kljub navodilom včasih dodajo; ta pomočnik jih odstrani oziroma prazno
// vrzel nadomesti z odgovorom.

const ANKI_MARKER = /\{\{\s*c\d+::\s*([^{}]*?)\s*(?:::\s*([^{}]*?)\s*)?\}\}/g;
const BRACED = /\{\{\s*([^{}]*?)\s*(?:::\s*([^{}]*?)\s*)?\}\}/g;
const BLANK = /\{\{\s*[_.·…\-–—\s]*\s*\}\}|\[\s*[_.·…\-–—\s]*\s*\]|_{2,}/;

function unwrapAnswer(value) {
  return String(value ?? '')
    .trim()
    .replace(/^\{\{\s*c\d+::\s*([^{}]*?)\s*(?:::[^{}]*?)?\}\}$/, '$1')
    .replace(/^\{\{\s*([^{}]*?)\s*(?:::[^{}]*?)?\}\}$/, '$1')
    .trim();
}

// Namig iz Anki oznake ostane v stavku, le zapišemo ga v oklepajih.
function markerText(value, hint) {
  const text = String(value ?? '').trim();
  const hintText = String(hint ?? '').trim();
  return hintText ? `${text} (${hintText})` : text;
}

// Zunanji matematični oklepaji, ki jih model včasih doda samo na eno stran.
const MATH_WRAPPER = /^(\$\$|\$|\\\(|\\\[)([\s\S]*?)(\$\$|\$|\\\)|\\\])$/;
const MATH_DELIMITER_PAIRS = { '$$': '$$', $: '$', '\\(': '\\)', '\\[': '\\]' };

function stripMathDelimiters(value) {
  const text = String(value ?? '').trim();
  const match = text.match(MATH_WRAPPER);
  if (!match || MATH_DELIMITER_PAIRS[match[1]] !== match[3]) return null;
  const inner = match[2].trim();
  return inner && inner !== text ? inner : null;
}

function compactText(text) {
  const chars = [];
  const indexes = [];
  for (let i = 0; i < text.length; i += 1) {
    if (!/\s/.test(text[i])) {
      chars.push(text[i]);
      indexes.push(i);
    }
  }
  return { value: chars.join(''), indexes };
}

// Poišče odgovor v stavku tudi, kadar se od njega razlikuje po presledkih ali
// zunanjih $...$ / \(...\) oklepajih. Vrne meje dejanskega odseka v stavku.
function findAnswerSpan(sentence, answer) {
  const exact = sentence.indexOf(answer);
  if (exact !== -1) return { start: exact, end: exact + answer.length };

  const compactSentence = compactText(sentence);
  for (const candidate of [answer, stripMathDelimiters(answer)]) {
    if (!candidate) continue;
    const compactAnswer = compactText(candidate).value;
    if (!compactAnswer) continue;
    const compactIndex = compactSentence.value.indexOf(compactAnswer);
    if (compactIndex === -1) continue;
    const start = compactSentence.indexes[compactIndex];
    const end = compactSentence.indexes[compactIndex + compactAnswer.length - 1] + 1;
    return { start, end };
  }
  return null;
}

export function normalizeCloze(front, back) {
  const answer = unwrapAnswer(back);
  let sentence = typeof front === 'string' ? front : '';
  if (!answer || !sentence.trim()) return { front: sentence, back: answer };

  // {{c1::odgovor}} in {{c1::odgovor::namig}} -> odgovor oziroma odgovor (namig)
  sentence = sentence.replace(ANKI_MARKER, (match, value, hint) =>
    markerText(value, hint)
  );

  // {{odgovor}} in {{odgovor::namig}} -> odgovor oziroma odgovor (namig).
  // Druge oklepaje (npr. del LaTeXa) pustimo pri miru.
  sentence = sentence.replace(BRACED, (match, value, hint) =>
    value.trim() === answer ? markerText(value, hint) : match
  );

  // Modeli pri LaTeXu včasih drugače postavijo dolarske oklepaje ali presledke
  // (npr. front vsebuje $x = \frac{...}$, back pa $\frac{...}$). Za prikaz mora
  // biti odgovor točen del stavka, zato v takem primeru uporabimo dejanski
  // odsek iz stavka.
  const span = findAnswerSpan(sentence, answer);
  if (span) {
    return { front: sentence, back: sentence.slice(span.start, span.end) };
  }

  // Prazno vrzel nadomestimo z odgovorom, da se stavek v vmesniku pravilno
  // prikaže (vrzel nato nariše pogled sam). Namig v oklepajih se ne spremeni.
  if (!sentence.includes(answer)) sentence = sentence.replace(BLANK, answer);

  return { front: sentence, back: answer };
}
