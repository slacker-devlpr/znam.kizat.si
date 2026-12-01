// Tabela javnih strani: pot, naslov in opis. Datoteko bere tudi gradnja (vite.config.js),
// ki iz nje za vsako pot ustvari HTML z vsebino in metapodatki, zato mora ostati čist JS.

export const SITE_URL = 'https://znam.kizat.si';

export const ROUTES = [
  {
    id: 'home',
    path: '/',
    title: 'Znam – Brezplačen AI tutor in pametno učenje',
    description:
      'Znam poslika tvoje zapiske in jih spremeni v flashcarde. Vadi, ponavljaj in se uči s svojim AI tutorjem. Brezplačno za dijake in študente.',
  },
  {
    id: 'how',
    path: '/kako-deluje',
    title: 'Kako deluje Znam – od zapiskov do flashcardov',
    description:
      'Korak za korakom: naloži ali poslikaj gradivo, preglej predlagane kartice, vadi, vprašaj AI tutorja in deli komplete s sošolci. Pregled funkcij in omejitev.',
  },
  {
    id: 'about',
    path: '/o-znamu',
    title: 'O Znamu in inštitutu KIZAT',
    description:
      'Zakaj je nastal Znam, za koga je in kdo ga razvija: Kokaljev inštitut za aplikativno tehnologijo (KIZAT), prostovoljna in nepridobitna organizacija.',
  },
  {
    id: 'help',
    path: '/pomoc',
    title: 'Pomoč in pogosta vprašanja o Znamu',
    description:
      'Odgovori o registraciji in podprtih šolah, kreditih, podprtih datotekah, vadbi, AI tutorju in deljenju kompletov. Kontakt: info@kizat.si.',
  },
];

export const NOT_FOUND_ROUTE = {
  id: 'notfound',
  path: null,
  title: 'Strani ni mogoče najti',
  description: 'Ta stran ne obstaja. Poglej, kaj ponuja Znam.',
  noindex: true,
};

export function normalizePath(pathname) {
  const trimmed = String(pathname || '/').replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

export function matchRoute(pathname) {
  const path = normalizePath(pathname);
  return ROUTES.find((route) => route.path === path) || null;
}

export function routeUrl(route) {
  return `${SITE_URL}${route.path === '/' ? '/' : route.path}`;
}
