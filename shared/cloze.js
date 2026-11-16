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

  // Prazno vrzel nadomestimo z odgovorom, da se stavek v vmesniku pravilno
  // prikaže (vrzel nato nariše pogled sam). Namig v oklepajih se ne spremeni.
  if (!sentence.includes(answer)) sentence = sentence.replace(BLANK, answer);

  return { front: sentence, back: answer };
}
