// Zaklepanje drsenja ozadja, ko je odprt prekrivni element (plošča, pogovorno
// okno, povečana slika ...). Števec poskrbi, da se drsenje sprosti šele, ko so
// zaprti vsi prekrivni elementi — tudi če so ugnezdeni.

// Drsenje strani upravlja element <html> (viewport), zato je treba poleg <body>
// zakleniti tudi <html>; samo body.style.overflow ni dovolj, kadar je v CSS
// nastavljen `html { overflow-x: hidden }`.
let lockCount = 0;

export function lockScroll() {
  lockCount += 1;
  document.documentElement.style.overflow = 'hidden';
  document.body.style.overflow = 'hidden';
}

export function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
  }
}
