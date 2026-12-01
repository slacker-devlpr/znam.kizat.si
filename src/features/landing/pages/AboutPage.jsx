import { ExternalLink, Mail } from 'lucide-react';
import { SiteLink } from '../SiteLink.jsx';
import { PrimaryCta } from '../components/PrimaryCta.jsx';
import { PageHero, SectionHead } from '../components/PageHero.jsx';
import { ClosingCta } from '../components/ClosingCta.jsx';
import { content } from '../content.js';

const PRINCIPLES = [
  {
    title: 'Podpora, ne nadomestilo',
    text: 'Znam ne uči namesto tebe. Prevzame dolgočasno pripravo gradiva, razumevanje in utrjevanje pa ostaneta tvoja.',
  },
  {
    title: 'Pregled je v tvojih rokah',
    text: 'Predlagane kartice se v komplet dodajo šele po tvoji potrditvi. Vsako lahko odznačiš ali popraviš.',
  },
  {
    title: 'Jasna pravila',
    text: 'Znam je brezplačen, AI funkcije pa omejujejo krediti. Koliko česa porabi, je zapisano vnaprej, ne šele ob računu.',
  },
];

const AI_BEHAVIOURS = [
  'Pri vadbi ti tutor pred razkritjem odgovora da namig, ne rešitve.',
  'Kartice predlaga in razlaga, ti pa odločaš, kaj ostane v kompletu.',
  'Odgovori in kartice so lahko napačni, zato jih preverjaj, kjer je pomembno.',
  'Ocene znanja si dodeliš sam/-a; Znam ne ugiba, kaj znaš.',
];

const FIELDS = [
  {
    title: 'Raziskave umetne inteligence',
    text: 'Preučevanje strojnega učenja, obdelave naravnega jezika in analize podatkov ter vrednotenje lastnih modelov v realnih okoljih.',
  },
  {
    title: 'Spletne in digitalne rešitve',
    text: 'Načrtovanje in razvoj spletnih aplikacij, platform in storitev, od analize zahtev do vzdrževanja.',
  },
  {
    title: 'Brezplačna orodja in aplikacije',
    text: 'Javno objavljena orodja, ki so brezplačno dostopna uporabnikom. Znam je eno od njih.',
  },
];

const TIMELINE = [
  {
    year: '2023',
    title: 'Anka AI',
    text: 'Nastane Anka AI, eden prvih slovenskih izobraževalnih AI klepetalnikov (danes arhiviran projekt).',
  },
  {
    year: '2024',
    title: 'Lastne rešitve',
    text: 'Razvoj zasebnih (naročniških) projektov in nadgradnja lastnih tehnoloških rešitev.',
  },
  {
    year: '2025',
    title: 'Prvi zunanji naročniki',
    text: 'Prvo sodelovanje z zunanjimi naročniki pri izdelavi spletnih strani in digitalnih rešitev.',
  },
  {
    year: '2026',
    title: 'Ustanovitev KIZAT',
    text: 'Skupina se organizira kot Kokaljev inštitut za aplikativno tehnologijo, ki raziskuje, razvija in javno objavlja projekte, med njimi Znam.',
  },
];

const OFFICIAL_LINKS = [
  { label: 'Domača stran inštituta', href: content.kizat.home },
  { label: 'O nas', href: content.kizat.about },
  { label: 'Projekti', href: content.kizat.projects },
  { label: 'Znam na strani projektov', href: content.kizat.znam },
  { label: 'Kontakt', href: content.kizat.contact },
];

function External({ href, children }) {
  return (
    <a className="text-link text-link--arrow" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
      <span className="sr-only"> (odpre se v novem zavihku)</span>
    </a>
  );
}

export function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="O Znamu in KIZAT"
        title="Manj priprave, več razumevanja"
        lead="Znam je nastal iz preprostega vprašanja: kako zmanjšati čas, ki ga učenci porabijo za pripravo gradiva, da ga več ostane za razumevanje in ponavljanje. Razvija ga Kokaljev inštitut za aplikativno tehnologijo."
      >
        <PrimaryCta>Začni se učiti brezplačno</PrimaryCta>
        <SiteLink to="/kako-deluje" className="btn btn--secondary">
          Kako deluje
        </SiteLink>
      </PageHero>

      <section className="sec" id="zakaj" aria-labelledby="why-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Zakaj Znam"
            id="why-title"
            title="Čas za učenje je predragocen za prepisovanje"
          />
          <div className="prose" data-reveal>
            <p>
              Kartice za ponavljanje so priljubljen učni pripomoček, a jih je treba najprej
              narediti, in priprava vzame čas, ki bi ga lahko namenil učenju. Znam ta prvi korak
              pospeši: iz fotografije zapiskov ali naložene datoteke pripravi predlog kartic, ti pa
              se lahko osredotočiš na pregled, vadbo in vprašanja.
            </p>
            <p>
              Zraven je tutor za trenutke, ko snovi ne razumeš, in možnost, da komplet deliš s
              sošolci. Vse je zbrano na enem mestu, brez oglasov in brez naročnine.
            </p>
          </div>
          <ul className="principles">
            {PRINCIPLES.map((item) => (
              <li className="principles__item" key={item.title} data-reveal>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="sec sec--tint" id="za-koga" aria-labelledby="who-title">
        <div className="sec__inner">
          <SectionHead eyebrow="Za koga" id="who-title" title="Za dijake in študente podprtih šol" />
          <div className="duo">
            <div className="duo__col" data-reveal>
              <h3>Znam je zate, če …</h3>
              <ul className="ticks">
                <li>se učiš iz zapiskov, učbenikov ali predstavitev, ki bi jih rad/-a imel/-a v kartični obliki;</li>
                <li>želiš snov redno ponavljati in videti, kaj že znaš;</li>
                <li>potrebuješ razlago v slovenščini, ko se kje zatakne;</li>
                <li>se rad/-a učiš skupaj s sošolci.</li>
              </ul>
            </div>
            <div className="duo__col" data-reveal>
              <h3>Dobro je vedeti</h3>
              <ul className="ticks ticks--muted">
                <li>
                  Registracija je trenutno mogoča le z e-pošto podprte šole ali fakultete, zato Znam
                  še ni dostopen vsem.
                </li>
                <li>Znam ne nadomešča učitelja ali učbenika in ne zagotavlja učnih rezultatov.</li>
                <li>AI funkcije so omejene s krediti, ki se dnevno obnavljajo.</li>
              </ul>
              <p className="duo__link">
                <SiteLink to="/pomoc#registracija" className="text-link">
                  Več o registraciji in šolah
                </SiteLink>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec" id="umetna-inteligenca" aria-labelledby="ai-title">
        <div className="sec__inner">
          <div className="statement" data-reveal>
            <p className="eyebrow">Umetna inteligenca pri učenju</p>
            <h2 className="statement__title" id="ai-title">
              Umetna inteligenca podpira učenje. Razumevanje ostane tvoje.
            </h2>
            <p className="statement__lead">
              Pri Znamu AI ne rešuje nalog namesto tebe. Pomaga pri pripravi in razlagi, pri čemer
              ostaja odločanje pri tebi.
            </p>
            <ul className="statement__list">
              {AI_BEHAVIOURS.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="sec sec--tint" id="kizat" aria-labelledby="kizat-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Inštitut"
            id="kizat-title"
            title="Kokaljev inštitut za aplikativno tehnologijo"
            lead="KIZAT je raziskovalni in aplikativni inštitut, ki deluje na področju umetne inteligence, spletnega razvoja in aplikativne tehnologije ter delo izvaja v obliki javnih in zasebnih projektov."
          />

          <aside className="legal-status" data-reveal>
            <strong>Pravni status.</strong> {content.footer.status} Tako ga opisuje tudi inštitut sam
            na svoji uradni strani.
          </aside>

          <ul className="fields">
            {FIELDS.map((field) => (
              <li className="fields__item" key={field.title} data-reveal>
                <h3>{field.title}</h3>
                <p>{field.text}</p>
              </li>
            ))}
          </ul>

          <div className="timeline" data-reveal>
            <h3 className="timeline__title">Pot inštituta</h3>
            <ol className="timeline__list">
              {TIMELINE.map((item) => (
                <li key={item.year}>
                  <span className="timeline__year">{item.year}</span>
                  <div>
                    <h4>{item.title}</h4>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="timeline__source">
              Povzeto po strani{' '}
              <a className="text-link" href={content.kizat.about} target="_blank" rel="noopener noreferrer">
                kizat.si/o-nas
                <span className="sr-only"> (odpre se v novem zavihku)</span>
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      <section className="sec" id="povezave" aria-labelledby="links-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Uradni viri"
            id="links-title"
            title="Poglej še na strani inštituta"
            lead="Vse o inštitutu in njegovih projektih, vključno z opisom Znama, je objavljeno na uradni strani kizat.si."
          />
          <div className="resources">
            <ul className="resources__list" data-reveal>
              {OFFICIAL_LINKS.map((link) => (
                <li key={link.href}>
                  <External href={link.href}>{link.label}</External>
                </li>
              ))}
            </ul>
            <div className="resources__contact" data-reveal>
              <span className="resources__icon" aria-hidden="true">
                <Mail size={22} strokeWidth={1.75} />
              </span>
              <h3>Vprašanja o Znamu</h3>
              <p>
                Piši na{' '}
                <a className="text-link" href={`mailto:${content.footer.email}`}>
                  {content.footer.email}
                </a>
                . Odgovore na pogosta vprašanja najdeš na strani{' '}
                <SiteLink to="/pomoc" className="text-link">
                  Pomoč
                </SiteLink>
                .
              </p>
            </div>
          </div>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
