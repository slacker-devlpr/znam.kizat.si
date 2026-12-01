// Besedilo javnih strani, ki se uporablja na več mestih (navigacija, noga, hero).
// Daljše besedilo posameznih strani je ob pripadajočih komponentah.
import { TOKEN_START, creditsLabel } from './credits.js';

export const content = {
  auth: {
    signup: 'Registracija',
    login: 'Prijava',
    openApp: 'Odpri aplikacijo',
  },

  logo: 'znam.kizat.si',

  nav: [
    { to: '/', label: 'Domov' },
    { to: '/kako-deluje', label: 'Kako deluje' },
    { to: '/o-znamu', label: 'O Znamu' },
    { to: '/pomoc', label: 'Pomoč' },
  ],

  hero: {
    badge: 'Brezplačno za dijake in študente',
    titleBefore: 'Poslikaj zapiske.',
    titleAccent: 'Nauči se vse.',
    subtitle:
      'Znam spremeni tvoje zapiske v flashcarde, ti pomaga vaditi in ti razloži snov, ko se zatakne. Vse v eni aplikaciji.',
    ctaPrimary: 'Začni se učiti brezplačno',
    ctaSecondary: 'Poglej, kako deluje',
    facts: ['Brez oglasov', 'Brez naročnine', `${creditsLabel(TOKEN_START)} ob registraciji`],
    eligibility:
      'Registracija je trenutno mogoča le z e-pošto podprte šole ali fakultete.',
    eligibilityLink: 'Več o tem',
  },

  demo: {
    labelQuestion: 'Vprašanje',
    labelAnswer: 'Odgovor',
    question: 'Kako se imenuje proces, pri katerem rastline pretvarjajo svetlobo v energijo?',
    answer: 'Fotosinteza',
    hintFlip: 'Tapni za odgovor',
    hintBack: 'Tapni za vprašanje',
  },

  footer: {
    title: 'Začni se učiti pametneje.',
    text: 'Pridruži se in spremeni zapiske v znanje.',
    cta: 'Začni zdaj',
    contact: 'Vprašanja? Piši na',
    email: 'info@kizat.si',
    credit: 'Zgradil',
    institute: 'Kokaljev inštitut za aplikativno tehnologijo',
    instituteUrl: 'https://www.kizat.si',
    copyright: 'Vse pravice pridržane.',
    blurb:
      'Brezplačna spletna aplikacija za učenje, ki jo razvija Kokaljev inštitut za aplikativno tehnologijo.',
    status:
      'KIZAT je prostovoljna in nepridobitna organizacija in ni registrirana pravna oseba.',
  },

  // Uradne strani inštituta (preverjeno na kizat.si).
  kizat: {
    home: 'https://www.kizat.si',
    about: 'https://www.kizat.si/o-nas',
    projects: 'https://www.kizat.si/projekti',
    znam: 'https://www.kizat.si/projekti/znam-kizat-si-mv9obyys37q',
    contact: 'https://www.kizat.si/kontakt',
  },
};
