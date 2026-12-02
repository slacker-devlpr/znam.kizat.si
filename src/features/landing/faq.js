// Pogosta vprašanja. Odgovori so navadno besedilo z neobveznimi povezavami
// v obliki [besedilo](/pot), [besedilo](https://…) ali [besedilo](mailto:…).
// Številke (krediti, velikosti datotek …) se berejo iz kode aplikacije.
import {
  EXTRACT_COST,
  TOKEN_CAP,
  TOKEN_DAILY,
  TOKEN_START,
  TUTOR_COST,
  creditsLabel,
} from './credits.js';
import { MAX_FLASHCARD_SOURCE_SIZE_MB } from '../../../shared/flashcardSources.js';
import { MAX_DECKS_PER_USER } from '../../../shared/deckLimits.js';
import {
  MAX_CARD_TEXT,
  MAX_EXTRACTED_DOCUMENT_CHARS,
} from '../../../shared/contentLimits.js';

export const CONTACT_EMAIL = 'info@kizat.si';

export const faqGroups = [
  {
    id: 'prvi-koraki',
    title: 'Prvi koraki',
    items: [
      {
        id: 'kaj-je-znam',
        q: 'Kaj je Znam?',
        a: 'Znam je brezplačna spletna aplikacija za učenje. Iz zapiskov, PDF-jev, predstavitev ali fotografij s pomočjo umetne inteligence pripravi predlog flashcardov (učnih kartic), ki jih pregledaš, urediš in vadiš. Ob strani imaš AI tutorja, ki ti razloži snov. Aplikacijo je razvil [Kokaljev inštitut za aplikativno tehnologijo](/o-znamu) (KIZAT).',
      },
      {
        id: 'kako-zacnem',
        q: 'Kako začnem?',
        a: `Odpri registracijo, vpiši šolski e-poštni naslov, vnesi šestmestno kodo, ki ti jo pošljemo po e-pošti, in nastavi geslo (vsaj 8 znakov). Nato dobiš ${creditsLabel(TOKEN_START)} in lahko ustvariš prvi komplet. Celoten postopek je razložen na strani [Kako deluje](/kako-deluje).`,
      },
      {
        id: 'naprava',
        q: 'Na čem deluje Znam?',
        a: 'Znam deluje v brskalniku na telefonu, tablici in računalniku, nameščati ti ni treba ničesar. Za hiter dostop ga lahko dodaš na začetni zaslon telefona.',
      },
    ],
  },
  {
    id: 'registracija',
    title: 'Registracija in šole',
    items: [
      {
        id: 'kdo-se-lahko-registrira',
        q: 'Kdo se lahko registrira?',
        a: 'Trenutno se lahko registrirajo le uporabniki z e-poštnim naslovom ene od podprtih šol ali fakultet. Seznam podprtih šol je omejen: če tvoje šole na njem ni, ti aplikacija to sporoči in se s tem naslovom ne moreš registrirati. Znam torej (še) ni odprt za vse.',
      },
      {
        id: 'moja-sola-ni-podprta',
        q: 'Moje šole ni na seznamu. Kaj lahko storim?',
        a: `Piši na [${CONTACT_EMAIL}](mailto:${CONTACT_EMAIL}) in navedi šolo ter domeno njenih e-poštnih naslovov. Dodajanja ne moremo obljubiti, bomo pa pogledali, kaj lahko naredimo.`,
      },
      {
        id: 'ne-dobim-kode',
        q: 'Ne dobim potrditvene kode.',
        a: 'Preveri mapo z nezaželeno pošto. Koda velja 10 minut. Novo kodo lahko zahtevaš po 20 sekundah, skupaj pa največ dvakrat ponovno. Po petih napačnih vnosih moraš kodo zahtevati znova.',
      },
      {
        id: 'pozabljeno-geslo',
        q: 'Pozabil/-a sem geslo.',
        a: 'V oknu za prijavo izberi »Pozabljeno geslo?«. Na e-pošto dobiš povezavo za ponastavitev, ki velja 30 minut.',
      },
      {
        id: 'izbris-racuna',
        q: 'Ali lahko izbrišem račun?',
        a: 'Da. V aplikaciji odpri Nastavitve in na dnu izberi »Izbriši račun«. Pozor: z istim e-poštnim naslovom potem ne boš mogel/-la ustvariti novega računa.',
      },
    ],
  },
  {
    id: 'krediti',
    title: 'Krediti in cena',
    items: [
      {
        id: 'koliko-stane',
        q: 'Koliko stane Znam?',
        a: 'Nič. Znam je za dijake in študente brezplačen, brez oglasov in brez obvezne naročnine. Uporabo AI funkcij omejujejo krediti, ne denar.',
      },
      {
        id: 'kaj-so-krediti',
        q: 'Kaj so krediti in koliko jih imam?',
        a: `Krediti merijo uporabo AI funkcij. Ob registraciji dobiš ${TOKEN_START}, vsak dan se ti prišteje ${TOKEN_DAILY}, skupaj pa jih lahko imaš največ ${TOKEN_CAP}. Kar presega to mejo, se ne kopiči. Trenutno stanje in čas do naslednjega dodatka vidiš v Nastavitvah.`,
      },
      {
        id: 'poraba-kreditov',
        q: 'Kaj porabi kredite?',
        a: `Sporočilo tutorju porabi ${creditsLabel(TUTOR_COST)}, tudi če tutor v odgovoru predlaga kartice. Pomoč tutorja pri posamezni kartici med vadbo porabi ${creditsLabel(TUTOR_COST)} na odgovor. Pretvorba datoteke ali fotografije v flashcarde porabi ${creditsLabel(EXTRACT_COST)}. Vse ostalo (ročno ustvarjanje in urejanje kartic, vadba, deljenje, izvoz) kreditov ne porabi. Kredit se odšteje, ko se obdelava začne, zato se lahko porabi tudi, če AI na koncu ne vrne uporabnega rezultata.`,
      },
      {
        id: 'zmanjka-kreditov',
        q: 'Kaj, če mi zmanjka kreditov?',
        a: 'AI funkcije so takrat začasno nedostopne, vse ostalo deluje naprej: vadiš lahko, urejaš kartice in jih dodajaš ročno. Ko se ti prištejejo novi krediti, lahko AI spet uporabljaš.',
      },
    ],
  },
  {
    id: 'gradivo',
    title: 'Gradivo in flashcardi',
    items: [
      {
        id: 'podprte-datoteke',
        q: 'Katere datoteke lahko naložim?',
        a: `PDF, Word (DOC, DOCX), PowerPoint (PPT, PPTX) in slike (PNG, JPEG, WebP, GIF, BMP, TIFF). Datoteka je lahko velika največ ${MAX_FLASHCARD_SOURCE_SIZE_MB} MB. Zapiske lahko tudi neposredno poslikaš s telefonom.`,
      },
      {
        id: 'vrste-kartic',
        q: 'Kakšne vrste kartic obstajajo?',
        a: 'Tri: enosmerne (vprašanje in odgovor), dvosmerne (pojem in razlaga, ki ju lahko vadiš v obe smeri) in kartice »Dopolni«, kjer v stavku manjka del besedila. V kartice lahko pišeš z Markdownom, matematične izraze pa z LaTeXom.',
      },
      {
        id: 'ali-je-ai-natancen',
        q: 'Ali so AI kartice vedno pravilne?',
        a: 'Ne. Umetna inteligenca lahko napačno prebere zapiske, spregleda pomembno podrobnost ali zapiše netočnost. Zato vsak predlog najprej pregledaš: kartice lahko odznačiš, urediš in jih šele nato dodaš v komplet. Pomembna dejstva preveri v učbeniku ali pri učitelju.',
      },
      {
        id: 'dolga-gradiva',
        q: 'Kaj pa zelo dolga gradiva?',
        a: `Pri dokumentih (PDF, Word, PowerPoint) se upošteva omejena količina besedila, približno ${MAX_EXTRACTED_DOCUMENT_CHARS.toLocaleString('sl-SI')} znakov; daljše besedilo aplikacija skrajša. Za obsežno snov je zato bolje naložiti posamezna poglavja. Število kartic ni vnaprej določeno in je odvisno od gradiva.`,
      },
      {
        id: 'omejitve-kompletov',
        q: 'Ali so kakšne omejitve kompletov?',
        a: `Imaš lahko do ${MAX_DECKS_PER_USER} kompletov. Posamezna stran kartice sme imeti največ ${MAX_CARD_TEXT.toLocaleString('sl-SI')} znakov. Komplet lahko izvoziš kot besedilno datoteko (.txt).`,
      },
    ],
  },
  {
    id: 'vadba',
    title: 'Vadba in napredek',
    items: [
      {
        id: 'kako-poteka-vadba',
        q: 'Kako poteka vadba?',
        a: 'Pred začetkom izbereš, katere kartice želiš ponoviti (glede na stopnjo znanja in vrsto kartice) in koliko jih bo. Kartico obrneš, svoje znanje oceniš z »Ne znam«, »Delno znam« ali »Znam« in nadaljuješ. Ob koncu lahko težje kartice ponoviš še enkrat.',
      },
      {
        id: 'kako-se-belezi-napredek',
        q: 'Kako Znam beleži napredek?',
        a: 'Vsaka kartica ima stopnjo znanja: Ne znam, Delno znam ali Obvladam. »Znam« jo dvigne za eno stopnjo, »Ne znam« jo za eno spusti, »Delno znam« jo postavi na srednjo. Napredek kompleta je povprečje stopenj. Znam ti ne razporeja ponavljanja po dnevih: sam izbereš, kaj in kdaj boš vadil/-a.',
      },
      {
        id: 'ponastavi-napredek',
        q: 'Ali lahko napredek ponastavim?',
        a: 'Da. V možnostih kompleta izberi »Ponastavi napredek« in vse kartice se vrnejo na »Ne znam«.',
      },
    ],
  },
  {
    id: 'tutor',
    title: 'AI tutor',
    items: [
      {
        id: 'kaj-lahko-vprasam',
        q: 'Kaj lahko vprašam tutorja?',
        a: 'Karkoli o snovi: za razlago po korakih, za primer ali povzetek. Odgovarja v slovenščini. K vprašanju lahko dodaš sliko, odgovor pa lahko vsebuje oblikovano besedilo, formule in grafe. Tutor se sam odloči, ali bo iskal po spletu, pri uporabljenih virih pa prikaže povezave. Če izrecno prosiš za kartice, jih predlaga, dodane pa so šele, ko jih potrdiš.',
      },
      {
        id: 'ali-tutor-vedno-prav',
        q: 'Ali je tutor vedno pravilen?',
        a: 'Ne. Tutor je umetna inteligenca, ki se lahko zmoti, zato odgovore preveri, še posebej pri računih, letnicah in definicijah. Namenjen je razlagi in utrjevanju, ne nadomešča učitelja ali učbenika.',
      },
      {
        id: 'pomoc-pri-kartici',
        q: 'Kaj je pomoč tutorja pri kartici?',
        a: `Med vadbo lahko pri kartici odpreš tutorja. Dokler odgovora še nisi odkril/-a, ti da namig, ne da bi izdal rešitev. Ko je odgovor viden, ti ga lahko razloži. Vsak odgovor porabi ${creditsLabel(TUTOR_COST)}, pogovor pa se ne shrani.`,
      },
      {
        id: 'shranjevanje-pogovorov',
        q: 'Se pogovori s tutorjem shranjujejo?',
        a: 'Pogovori v zavihku Tutor se shranijo in jih lahko pozneje nadaljuješ. Pogovori ob posamezni kartici med vadbo se ne shranjujejo.',
      },
    ],
  },
  {
    id: 'deljenje',
    title: 'Deljenje kompletov',
    items: [
      {
        id: 'kako-delim',
        q: 'Kako delim komplet s sošolcem?',
        a: 'V možnostih kompleta izberi »Deli z sošolci« in vnesi e-poštni naslov sošolca. Prejemnik mora imeti račun v Znam. Ko povabilo sprejme, se komplet kopira v njegov račun.',
      },
      {
        id: 'kaj-sosolec-dobi',
        q: 'Kaj dobi sošolec in ali vidim njegov napredek?',
        a: 'Dobi svojo kopijo kompleta z imenom, barvo in karticami. Napredek se ne prenese, vsak začne na »Ne znam«, poznejše spremembe v tvojem kompletu pa se v njegovi kopiji ne pokažejo. Napredka drugih ne vidiš.',
      },
    ],
  },
  {
    id: 'zasebnost',
    title: 'Zasebnost',
    items: [
      {
        id: 'podatki-ai',
        q: 'Kam gredo besedila in slike, ki jih pošljem AI-ju?',
        a: 'Besedilo in slike, ki jih pošlješ tutorju ali naložiš za pretvorbo v kartice, obdeluje zunanji ponudnik umetne inteligence (DeepSeek). Tutor lahko vsebino pogovora uporabi za iskanje po spletu. Zato ne pošiljaj podatkov, ki jih ne želiš deliti s tem ponudnikom ali uporabiti pri iskanju. Celoten opis obdelave osebnih podatkov je v aplikaciji: Nastavitve, razdelek Zasebnost.',
      },
    ],
  },
];

const allItems = faqGroups.flatMap((group) => group.items);

export function pickFaq(ids) {
  return ids.map((id) => allItems.find((item) => item.id === id)).filter(Boolean);
}

export function plainText(text) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}
