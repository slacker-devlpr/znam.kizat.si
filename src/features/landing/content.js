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

  pageHeroes: {
    how: {
      eyebrow: 'Kako deluje',
      title: 'Od strani v zvezku do kompleta, ki ga znaš',
      lead: 'Znam te vodi skozi celotno pot: od gradiva, prek pregleda kartic in vadbe, do razlage tutorja. Spodaj je vsak korak razložen skupaj z omejitvami, ki jih je dobro poznati.',
      actions: ['Začni se učiti brezplačno', 'Pogosta vprašanja'],
    },
    about: {
      eyebrow: 'O Znamu in KIZAT',
      title: 'Manj priprave, več razumevanja',
      lead: 'Znam je nastal iz preprostega vprašanja: kako zmanjšati čas, ki ga učenci porabijo za pripravo gradiva, da ga več ostane za razumevanje in ponavljanje. Razvija ga Kokaljev inštitut za aplikativno tehnologijo.',
      actions: ['Začni se učiti brezplačno', 'Kako deluje'],
    },
    help: {
      eyebrow: 'Pomoč',
      title: 'Odgovori na pogosta vprašanja',
      lead: 'Registracija, krediti, podprte datoteke, vadba, tutor in deljenje. Če odgovora ne najdeš, nam piši.',
      actions: [],
    },
    notfound: {
      eyebrow: 'Napaka 404',
      title: 'Te strani ni mogoče najti',
      lead: 'Povezava morda ni več veljavna ali pa je v njej tipkarska napaka. Nadaljuj na eno od strani spodaj.',
      actions: ['Na začetno stran', 'Kako deluje', 'Pomoč'],
    },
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
