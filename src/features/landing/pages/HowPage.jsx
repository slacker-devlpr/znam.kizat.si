import { ArrowRight, ArrowUp, Info, Minus, ArrowDown } from 'lucide-react';
import { SiteLink } from '../SiteLink.jsx';
import { PrimaryCta } from '../components/PrimaryCta.jsx';
import { PageHero, SectionHead } from '../components/PageHero.jsx';
import { Walkthrough } from '../components/Walkthrough.jsx';
import { CardTypes } from '../components/CardTypes.jsx';
import { ClosingCta } from '../components/ClosingCta.jsx';
import { content } from '../content.js';
import { EXTRACT_COST, TOKEN_CAP, TOKEN_DAILY, TUTOR_COST, creditsLabel } from '../credits.js';
import { MAX_FLASHCARD_SOURCE_SIZE_MB } from '../../../../shared/flashcardSources.js';
import { MAX_DECKS_PER_USER } from '../../../../shared/deckLimits.js';
import {
  MAX_CARD_TEXT,
  MAX_EXTRACTED_DOCUMENT_CHARS,
} from '../../../../shared/contentLimits.js';

const LEVEL_RULES = [
  {
    answer: 'Znam',
    cls: 'up',
    Icon: ArrowUp,
    effect: 'Kartica napreduje za eno stopnjo (najvišja je »Obvladam«).',
  },
  {
    answer: 'Delno znam',
    cls: 'same',
    Icon: Minus,
    effect: 'Kartica postane »Delno znam«.',
  },
  {
    answer: 'Ne znam',
    cls: 'down',
    Icon: ArrowDown,
    effect: 'Kartica se spusti za eno stopnjo (najnižja je »Ne znam«).',
  },
];

const TUTOR_MODES = [
  {
    title: 'Pogovor v zavihku Tutor',
    rows: [
      ['Kdaj', 'Kadar želiš snov razložiti od začetka ali jo poglobiti.'],
      ['Kaj lahko', 'Vprašanja z besedilom, slikami, formulami in grafi; na izrecno prošnjo predlog kartic.'],
      ['Shranjevanje', 'Pogovori se shranijo, da jih lahko nadaljuješ.'],
      ['Poraba', `${creditsLabel(TUTOR_COST)} na sporočilo.`],
    ],
  },
  {
    title: 'Pomoč pri kartici med vadbo',
    rows: [
      ['Kdaj', 'Kadar se zatakne pri določeni kartici.'],
      ['Kaj lahko', 'Pred razkritjem odgovora da namig, brez rešitve; po razkritju razloži odgovor.'],
      ['Shranjevanje', 'Pogovor se ne shrani.'],
      ['Poraba', `${creditsLabel(TUTOR_COST)} na odgovor.`],
    ],
  },
];

const LIMITS = [
  {
    title: 'Podprto gradivo',
    text: `PDF, Word (DOC, DOCX), PowerPoint (PPT, PPTX) in slike (PNG, JPEG, WebP, GIF, BMP, TIFF), do ${MAX_FLASHCARD_SOURCE_SIZE_MB} MB na datoteko.`,
  },
  {
    title: 'Dolga gradiva',
    text: `Pri dokumentih se upošteva približno ${MAX_EXTRACTED_DOCUMENT_CHARS.toLocaleString('sl-SI')} znakov besedila, daljše se skrajša. Obsežno snov naloži po poglavjih.`,
  },
  {
    title: 'AI se lahko zmoti',
    text: 'Predlagane kartice in odgovori tutorja niso zagotovilo. Preglej jih in pomembna dejstva preveri v učbeniku ali pri učitelju.',
  },
  {
    title: 'Krediti niso neomejeni',
    text: `Največ ${TOKEN_CAP} kreditov, dnevno +${TOKEN_DAILY}. Pretvorba gradiva porabi ${creditsLabel(EXTRACT_COST)}, sporočilo tutorju ${creditsLabel(TUTOR_COST)}.`,
  },
  {
    title: 'Omejitve vsebine',
    text: `Do ${MAX_DECKS_PER_USER} kompletov na račun, posamezna stran kartice pa do ${MAX_CARD_TEXT.toLocaleString('sl-SI')} znakov.`,
  },
  {
    title: 'Dostop za podprte šole',
    text: 'Registracija je trenutno mogoča le z e-pošto podprte šole ali fakultete. Brez računa Znama ni mogoče uporabljati.',
  },
];

export function HowPage() {
  return (
    <>
      <PageHero {...content.pageHeroes.how}>
        <PrimaryCta>{content.pageHeroes.how.actions[0]}</PrimaryCta>
        <SiteLink to="/pomoc" className="btn btn--secondary">
          {content.pageHeroes.how.actions[1]}
        </SiteLink>
      </PageHero>

      <section className="sec" id="pot" aria-labelledby="path-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Učna pot"
            id="path-title"
            title="Šest korakov od gradiva do znanja"
            lead="Izberi korak in poglej, kaj počneš v aplikaciji, kaj ti Znam pripravi in česa ne naredi namesto tebe."
          />
          <div data-reveal>
            <Walkthrough />
          </div>
        </div>
      </section>

      <section className="sec sec--tint" id="vrste-kartic" aria-labelledby="types-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Vrste kartic"
            id="types-title"
            title="Prava kartica za pravo snov"
            lead="Pri pretvorbi gradiva Znam izbere vrsto kartice glede na vsebino, ti pa jo lahko kadar koli spremeniš. Preizkusi vse tri."
          />
          <CardTypes />
        </div>
      </section>

      <section className="sec" id="vadba" aria-labelledby="practice-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Vadba"
            id="practice-title"
            title="Vadba se prilagodi tvojemu znanju"
            lead="Vsaka kartica ima stopnjo znanja. Ob vadbi izbereš, katere stopnje in vrste kartic želiš ponoviti ter koliko jih bo."
          />
          <div className="split">
            <div className="split__main" data-reveal>
              <ol className="steps">
                <li>
                  <h3>Izberi, kaj ponoviš</h3>
                  <p>
                    Stopnje: »Ne znam«, »Delno znam« in »Obvladam«. Vrste: enosmerne, dvosmerne in
                    »Dopolni«. Nastaviš še število kartic; aplikacija pokaže, koliko jih ustreza
                    izbiri.
                  </p>
                </li>
                <li>
                  <h3>Obrni kartico in oceni odgovor</h3>
                  <p>
                    Najprej se spomniš odgovora, nato kartico obrneš in oceniš, kako dobro si ga
                    poznal/-a.
                  </p>
                </li>
                <li>
                  <h3>Ponovi težje kartice</h3>
                  <p>
                    Po koncu vadbe vidiš, katere kartice so napredovale, ostale enake ali se
                    poslabšale. Tiste, ki jih še ne obvladaš, lahko takoj ponoviš.
                  </p>
                </li>
              </ol>
            </div>
            <div className="split__side" data-reveal>
              <div className="rules">
                <h3 className="rules__title">Kaj naredi tvoja ocena</h3>
                <ul>
                  {LEVEL_RULES.map(({ answer, cls, Icon, effect }) => (
                    <li className={`rules__item rules__item--${cls}`} key={answer}>
                      <span className="rules__icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={2.25} />
                      </span>
                      <span>
                        <strong>{answer}:</strong> {effect}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="rules__note">
                  Napredek kompleta je povprečje stopenj vseh kartic. Znam ne razporeja ponavljanja
                  po dnevih: kaj in kdaj boš vadil/-a, izbereš sam/-a.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec sec--tint" id="tutor" aria-labelledby="tutor-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="AI tutor"
            id="tutor-title"
            title="Dva načina, kako ti pomaga tutor"
            lead="Tutor je namenjen razlagi in utrjevanju, ne reševanju namesto tebe. Odgovarja v slovenščini."
          />
          <div className="modes">
            {TUTOR_MODES.map((mode) => (
              <article className="modes__item" key={mode.title} data-reveal>
                <h3 className="modes__title">{mode.title}</h3>
                <dl className="modes__list">
                  {mode.rows.map(([term, description]) => (
                    <div key={term}>
                      <dt>{term}</dt>
                      <dd>{description}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="sec" id="omejitve" aria-labelledby="limits-title">
        <div className="sec__inner">
          <SectionHead
            eyebrow="Dobro je vedeti"
            id="limits-title"
            title="Kaj Znam zmore in kje so meje"
            lead="Raje vnaprej poveš, kje so omejitve, kot da te presenetijo sredi učenja."
          />
          <ul className="limits">
            {LIMITS.map((item) => (
              <li className="limits__item" key={item.title} data-reveal>
                <span className="limits__check" aria-hidden="true">
                  <Info size={16} strokeWidth={2.5} />
                </span>
                <h3 className="limits__title">{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ul>
          <p className="sec__more" data-reveal>
            <SiteLink to="/pomoc#krediti" className="text-link text-link--arrow">
              Podrobnosti o kreditih
              <ArrowRight size={18} strokeWidth={2} aria-hidden="true" />
            </SiteLink>
          </p>
        </div>
      </section>

      <ClosingCta />
    </>
  );
}
