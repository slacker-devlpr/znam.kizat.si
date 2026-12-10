import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  ExternalLink,
  GraduationCap,
  Layers,
  Lightbulb,
  MessageCircle,
  RefreshCw,
  ScanLine,
  Share2,
  TextCursorInput,
  X,
} from 'lucide-react';
import { SiteLink } from '../SiteLink.jsx';
import { PrimaryCta } from '../components/PrimaryCta.jsx';
import { SectionHead } from '../components/PageHero.jsx';
import { FlashcardDemo } from '../components/FlashcardDemo.jsx';
import { NotesToCards } from '../components/NotesToCards.jsx';
import { CreditPlanner } from '../components/CreditPlanner.jsx';
import { Accordion, useOpenSet } from '../components/Accordion.jsx';
import { ClosingCta } from '../components/ClosingCta.jsx';
import { DeckMock, PracticeMock, TutorMock } from '../components/Mockups.jsx';
import { content } from '../content.js';
import { pickFaq } from '../faq.js';
import {
  EXTRACT_COST,
  TOKEN_CAP,
  TOKEN_DAILY,
  TOKEN_START,
  TUTOR_COST,
  creditsLabel,
} from '../credits.js';

const JOURNEY = [
  {
    title: 'Gradivo',
    text: 'Poslikaš zapiske ali naložiš PDF, Word, PowerPoint ali sliko.',
  },
  {
    title: 'Pregled',
    text: 'Znam predlaga kartice, ti jih pregledaš in po potrebi popraviš.',
  },
  {
    title: 'Vadba',
    text: 'Vadiš izbrane kartice in vsako oceniš: Ne znam, Delno znam ali Znam.',
  },
  {
    title: 'Tutor',
    text: 'Ko se zatakne, vprašaš tutorja in snov dobiš razloženo.',
  },
];

const COSTS = [
  { label: 'Sporočilo tutorju', cost: creditsLabel(TUTOR_COST) },
  { label: 'Pomoč tutorja pri kartici', cost: creditsLabel(TUTOR_COST) },
  { label: 'Pretvorba gradiva v flashcarde', cost: creditsLabel(EXTRACT_COST) },
  { label: 'Vadba, urejanje, deljenje', cost: '0 kreditov' },
];

const HOME_FAQ = [
  'kdo-se-lahko-registrira',
  'kaj-so-krediti',
  'podprte-datoteke',
  'ali-je-ai-natancen',
  'kako-delim',
];

function Hero() {
  return (
    <section className="hero">
      <div className="hero__inner">
        <div className="hero__copy" data-reveal>
          <span className="hero__badge">
            <GraduationCap size={18} strokeWidth={1.75} aria-hidden="true" />
            {content.hero.badge}
          </span>
          <h1 className="hero__title">
            {content.hero.titleBefore}
            <br />
            <span className="hero__title-accent">{content.hero.titleAccent}</span>
          </h1>
          <p className="hero__subtitle">{content.hero.subtitle}</p>
          <div className="hero__actions">
            <PrimaryCta>{content.hero.ctaPrimary}</PrimaryCta>
            <SiteLink to="/kako-deluje" className="btn btn--secondary">
              {content.hero.ctaSecondary}
            </SiteLink>
          </div>
          <ul className="hero__facts" aria-label="Na kratko">
            {content.hero.facts.map((fact) => (
              <li key={fact}>
                <Check size={16} strokeWidth={2.25} aria-hidden="true" />
                {fact}
              </li>
            ))}
          </ul>
          <p className="hero__eligibility">
            {content.hero.eligibility}{' '}
            <SiteLink to="/pomoc#kdo-se-lahko-registrira" className="text-link">
              {content.hero.eligibilityLink}
            </SiteLink>
          </p>
        </div>

        <FlashcardDemo />
      </div>
    </section>
  );
}

function Journey() {
  return (
    <section className="sec" id="od-zapiskov-do-znanja" aria-labelledby="journey-title">
      <div className="sec__inner">
        <SectionHead
          eyebrow="Od zapiskov do znanja"
          id="journey-title"
          title="Manj prepisovanja, več razumevanja"
          lead="Priprava gradiva vzame veliko časa, ki bi ga lahko porabil za učenje. Znam prevzame prvi del: iz gradiva pripravi predlog kartic. Ostalo ostane tvoje."
        />
        <div data-reveal>
          <NotesToCards />
        </div>
        <ol className="journey" data-reveal>
          {JOURNEY.map((step, i) => (
            <li className="journey__step" key={step.title}>
              <span className="journey__num" aria-hidden="true">
                {i + 1}
              </span>
              <h3 className="journey__title">{step.title}</h3>
              <p className="journey__text">{step.text}</p>
            </li>
          ))}
        </ol>
        <p className="sec__more" data-reveal>
          <SiteLink to="/kako-deluje" className="text-link text-link--arrow">
            Celoten postopek po korakih
            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
          </SiteLink>
        </p>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section className="sec sec--tint" id="funkcije" aria-labelledby="features-title">
      <div className="sec__inner">
        <SectionHead
          eyebrow="Kaj dobiš"
          id="features-title"
          title="Orodja za učenje, ki delujejo skupaj"
          lead="Ne gre za zbirko ločenih trikov. Kartice, vadba, tutor in deljenje so povezani v eno učno pot."
        />

        <div className="bento">
          <article className="bento__tile bento__tile--wide bento__tile--accent" data-reveal>
            <span className="bento__icon" aria-hidden="true">
              <ScanLine size={26} strokeWidth={1.75} />
            </span>
            <h3 className="bento__title">Flashcardi iz tvojega gradiva</h3>
            <p className="bento__text">
              Poslikaj stran iz zvezka ali naloži datoteko. Znam prebere gradivo in predlaga kartice,
              ti pa jih pregledaš in urediš, preden pridejo v komplet.
            </p>
            <ul className="bento__chips" aria-label="Podprte vrste gradiva">
              <li>PDF</li>
              <li>Word</li>
              <li>PowerPoint</li>
              <li>Slike</li>
            </ul>
            <p className="bento__foot">Pretvorba porabi {creditsLabel(EXTRACT_COST)}.</p>
          </article>

          <article className="bento__tile" data-reveal>
            <span className="bento__icon" aria-hidden="true">
              <Layers size={26} strokeWidth={1.75} />
            </span>
            <h3 className="bento__title">Tri vrste kartic</h3>
            <p className="bento__text">
              Enosmerne, dvosmerne in kartice z vrzeljo. Podprte so tudi matematične formule.
            </p>
            <ul className="bento__types" aria-hidden="true">
              <li>
                <ArrowRight size={16} strokeWidth={2} /> Enosmerna
              </li>
              <li>
                <ArrowRightLeft size={16} strokeWidth={2} /> Dvosmerna
              </li>
              <li>
                <TextCursorInput size={16} strokeWidth={2} /> Dopolni
              </li>
            </ul>
          </article>

          <article className="bento__tile" data-reveal>
            <span className="bento__icon" aria-hidden="true">
              <RefreshCw size={26} strokeWidth={1.75} />
            </span>
            <h3 className="bento__title">Vadba po tvoji meri</h3>
            <p className="bento__text">
              Izbereš, katere kartice boš ponovil/-a. Vsaka ima stopnjo znanja, težje kartice pa
              lahko na koncu vadbe ponoviš.
            </p>
            <ul className="bento__levels" aria-hidden="true">
              <li className="is-poor">
                <X size={14} strokeWidth={2.5} /> Ne znam
              </li>
              <li className="is-ok">
                <RefreshCw size={14} strokeWidth={2.5} /> Delno znam
              </li>
              <li className="is-well">
                <Check size={14} strokeWidth={2.5} /> Obvladam
              </li>
            </ul>
          </article>

          <article className="bento__tile bento__tile--wide" data-reveal>
            <span className="bento__icon" aria-hidden="true">
              <MessageCircle size={26} strokeWidth={1.75} />
            </span>
            <h3 className="bento__title">Tutor, ki ti razloži</h3>
            <p className="bento__text">
              Vprašaj karkoli o snovi. Tutor odgovarja v slovenščini, razume slike in formule, med
              vadbo pa ti pri kartici da namig, ne da bi izdal odgovor.
            </p>
            <div className="bento__bubbles" aria-hidden="true">
              <span className="bento__bubble bento__bubble--user">Ne razumem, zakaj je to res.</span>
              <span className="bento__bubble bento__bubble--tutor">
                <Lightbulb size={14} strokeWidth={2} /> Poglejva po korakih …
              </span>
            </div>
            <p className="bento__foot">Sporočilo porabi {creditsLabel(TUTOR_COST)}.</p>
          </article>

          <article className="bento__tile bento__tile--full" data-reveal>
            <span className="bento__icon" aria-hidden="true">
              <Share2 size={26} strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="bento__title">Deli s sošolci</h3>
              <p className="bento__text">
                Komplet pošlješ sošolcu z e-pošto. Ko povabilo sprejme, dobi svojo kopijo kompleta
                s karticami. Prejemnik mora imeti račun v Znam.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

function Preview() {
  return (
    <section className="sec" id="pogled-v-aplikacijo" aria-labelledby="preview-title">
      <div className="sec__inner">
        <SectionHead
          eyebrow="Pogled v aplikacijo"
          id="preview-title"
          title="Tako izgleda učenje v Znamu"
          lead="Komplet z napredkom, vadba s tremi ocenami znanja in pogovor s tutorjem."
        />
        <div className="previews">
          <div className="previews__item previews__item--a" data-reveal>
            <DeckMock />
          </div>
          <div className="previews__item previews__item--b" data-reveal>
            <PracticeMock />
          </div>
          <div className="previews__item previews__item--c" data-reveal>
            <TutorMock />
          </div>
        </div>
        <p className="sec__caption" data-reveal>
          Ilustracije vmesnika z izmišljenimi primeri, ne dejanski posnetki zaslona.
        </p>
      </div>
    </section>
  );
}

function About() {
  return (
    <section className="sec" id="o-institutu" aria-labelledby="institute-title">
      <div className="sec__inner">
        <div className="institute" data-reveal>
          <div className="institute__copy">
            <p className="eyebrow">Za Znamom stoji KIZAT</p>
            <h2 className="institute__title" id="institute-title">
              Zgradil ga je Kokaljev inštitut za aplikativno tehnologijo
            </h2>
            <p>
              KIZAT je skupina, ki raziskuje umetno inteligenco, razvija spletne rešitve in javno
              objavlja projekte. Znam je eden od njegovih javnih projektov. Cilj ni nadomestiti
              samostojnega učenja, ampak ga podpreti z orodji, ki poenostavijo pripravo gradiva.
            </p>
            <p className="institute__status">
              KIZAT je prostovoljna in nepridobitna organizacija in ni registrirana pravna oseba.
            </p>
            <div className="institute__links">
              <SiteLink to="/o-znamu" className="btn btn--primary">
                O Znamu in inštitutu
              </SiteLink>
              <a
                className="text-link text-link--arrow"
                href={content.kizat.home}
                target="_blank"
                rel="noopener noreferrer"
              >
                kizat.si
                <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />
                <span className="sr-only"> (odpre se v novem zavihku)</span>
              </a>
            </div>
          </div>
          <dl className="institute__facts">
            <div>
              <dt>Področja dela</dt>
              <dd>Umetna inteligenca, spletne in digitalne rešitve, aplikativni projekti</dd>
            </div>
            <div>
              <dt>Znam na uradni strani</dt>
              <dd>
                <a
                  className="text-link"
                  href={content.kizat.znam}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Projektna stran na kizat.si
                  <span className="sr-only"> (odpre se v novem zavihku)</span>
                </a>
              </dd>
            </div>
            <div>
              <dt>Kontakt</dt>
              <dd>
                <a className="text-link" href={`mailto:${content.footer.email}`}>
                  {content.footer.email}
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

function Access() {
  return (
    <section className="sec sec--tint" id="brezplacno" aria-labelledby="access-title">
      <div className="sec__inner">
        <SectionHead
          eyebrow="Dostop in krediti"
          id="access-title"
          title="Brezplačno, z jasnimi pravili"
          lead="Znam ne stane nič. AI funkcije omejujejo krediti, ne denar, zato vnaprej veš, koliko lahko narediš."
        />

        <div className="access">
          <div className="access__main" data-reveal>
            <div className="access__price">
              <span className="access__amount">0 €</span>
              <span className="access__amount-note">za dijake in študente</span>
            </div>
            <ul className="access__bullets">
              <li>
                <Check size={18} strokeWidth={2} aria-hidden="true" />
                Brez plačila
              </li>
              <li>
                <Check size={18} strokeWidth={2} aria-hidden="true" />
                Brez oglasov
              </li>
              <li>
                <Check size={18} strokeWidth={2} aria-hidden="true" />
                Brez obvezne naročnine
              </li>
            </ul>
            <p className="access__text">
              Ob registraciji dobiš {creditsLabel(TOKEN_START)}, vsak dan se ti prišteje{' '}
              {creditsLabel(TOKEN_DAILY)}, imaš pa jih lahko največ {TOKEN_CAP}.
            </p>
            <table className="access__costs">
              <caption className="sr-only">Poraba kreditov po dejanjih</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Dejanje</th>
                  <th scope="col">Poraba</th>
                </tr>
              </thead>
              <tbody>
                {COSTS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>{row.cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PrimaryCta>Ustvari brezplačen račun</PrimaryCta>
          </div>

          <div className="access__side">
            <div data-reveal>
              <CreditPlanner />
            </div>
            <aside className="access__eligibility" data-reveal>
              <h3>Kdo se lahko registrira?</h3>
              <p>
                Računi so trenutno odprti le za uporabnike z e-pošto podprtih šol in fakultet. Znam
                ni (še) na voljo vsem. Če tvoje šole ni na seznamu, ti aplikacija to sporoči.
              </p>
              <SiteLink to="/pomoc#registracija" className="text-link text-link--arrow">
                Registracija in šole
                <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
              </SiteLink>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}

function HomeFaq() {
  const { open, toggle } = useOpenSet();
  return (
    <section className="sec" id="vprasanja" aria-labelledby="faq-title">
      <div className="sec__inner sec__inner--narrow">
        <SectionHead eyebrow="Vprašanja" id="faq-title" title="Najpogostejša vprašanja" />
        <div data-reveal>
          <Accordion items={pickFaq(HOME_FAQ)} open={open} onToggle={toggle} />
        </div>
        <p className="sec__more" data-reveal>
          <SiteLink to="/pomoc" className="text-link text-link--arrow">
            Vsa vprašanja in odgovori
            <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
          </SiteLink>
        </p>
      </div>
    </section>
  );
}

export function HomePage() {
  return (
    <>
      <Hero />
      <Journey />
      <Features />
      <Preview />
      <About />
      <Access />
      <HomeFaq />
      <ClosingCta />
    </>
  );
}
