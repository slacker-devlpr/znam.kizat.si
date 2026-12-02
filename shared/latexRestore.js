// Ko model v JSON-u pozabi podvojiti poševnico v LaTeXu, jo JSON.parse razume
// kot ubežno zaporedje: \b, \f in \r v LaTeXu pomenijo \begin, \frac oziroma
// \right, v JSON-u pa so to kontrolni znaki. Ubežni znak požre tudi črko
// ukaza, zato jo je treba pri obnovi vrniti. Tabulator in prelom vrstice sta
// lahko namerna, zato ju obnovimo le, kadar jima sledi nedvoumen začetek
// ukaza (\text, \times, \neq ...).
const LATEX_AFTER_TAB =
  /\t(?=ext[{\s(\[]|imes|heta|au(?![a-zA-Zčšžćđ])|riangle|ilde|frac|herefore|o(?![a-zA-Zčšžćđ])|an(?:h)?(?![a-zA-Zčšžćđ])|op(?![a-zA-Zčšžćđ]))/g;
const LATEX_AFTER_NEWLINE =
  /\n(?=(?:eq|e|otin|ot|u|abla|atural|eg|exists|geq|gtr|i|ni|parallel|prec|preceq|rightarrow|Rightarrow|subseteq?|sim|simeq|supseteq?|triangleleft|triangleright|vdash|Vdash|warrow|wedge|wr|olimits|ewline)(?![a-zA-Zčšžćđ]))/g;

export function restoreLatex(value) {
  return value
    .replace(/\u0008/g, '\\b')
    .replace(/\u000c/g, '\\f')
    .replace(/\u000d/g, '\\r')
    .replace(LATEX_AFTER_TAB, '\\t')
    .replace(LATEX_AFTER_NEWLINE, '\\n');
}
