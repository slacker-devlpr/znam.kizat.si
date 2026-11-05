// Zaklep drsenja strani, kadar je odprto pojavno okno (plošča, pogovorno okno,
// prekrivka). Zaklep je štet — stran ostane zaklenjena, dokler ni zaprto še zadnje
// okno, zato se okna lahko odpirajo eno nad drugim (npr. pogovorno okno nad ploščo).

let lockCount = 0;
let savedHtmlOverflow = '';
let savedBodyOverflow = '';

export function lockScroll() {
  lockCount += 1;
  if (lockCount > 1) return;

  const html = document.documentElement;
  savedHtmlOverflow = html.style.overflow;
  savedBodyOverflow = document.body.style.overflow;

  // Zaklenemo tudi <html>: base.css mu nastavi overflow-x: hidden, zato drsenje
  // pogleda ne prehaja na <body> in body { overflow: hidden } sam ne zadošča.
  html.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
}

export function unlockScroll() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount > 0) return;

  document.documentElement.style.overflow = savedHtmlOverflow;
  document.body.style.overflow = savedBodyOverflow;
  savedHtmlOverflow = '';
  savedBodyOverflow = '';
}
