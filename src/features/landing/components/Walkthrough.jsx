import { useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Camera,
  Layers,
  ListChecks,
  Repeat,
  Share2,
} from 'lucide-react';
import { Mock } from './Mockups.jsx';
import { RichText } from './RichText.jsx';
import { EXTRACT_COST, TUTOR_COST, creditsLabel } from '../credits.js';
import { MAX_FLASHCARD_SOURCE_SIZE_MB } from '../../../../shared/flashcardSources.js';
import { MAX_DECKS_PER_USER } from '../../../../shared/deckLimits.js';

const STEPS = [
  {
    id: 'gradivo',
    label: 'Gradivo',
    Icon: Camera,
    title: 'Naloži ali poslikaj gradivo',
    text: 'V kompletu izberi »Dodaj flashcard« in nato »Poslikaj ali naloži«. Zapiske poslikaš s telefonom ali pa naložiš datoteko.',
    points: [
      'PDF, Word, PowerPoint in slike (PNG, JPEG, WebP, GIF, BMP, TIFF)',
      `Največ ${MAX_FLASHCARD_SOURCE_SIZE_MB} MB na datoteko`,
      `Pretvorba porabi ${creditsLabel(EXTRACT_COST)}`,
    ],
    note: 'Zelo dolge dokumente aplikacija skrajša, zato za obsežno snov raje naloži posamezna poglavja. Gradivo obdeluje zunanji ponudnik umetne inteligence, zato ne nalagaj podatkov, ki jih ne želiš deliti.',
  },
  {
    id: 'pregled',
    label: 'Pregled',
    Icon: ListChecks,
    title: 'Preglej in uredi predloge',
    text: 'Znam predlaga kartice, v komplet pa pridejo šele, ko jih potrdiš. Vsako kartico lahko odznačiš, odpreš v predogledu ali popraviš.',
    points: [
      'Tri vrste kartic: enosmerna, dvosmerna in »Dopolni«',
      'Besedilo lahko vsebuje Markdown in matematične formule (LaTeX)',
      'Kartic, ki niso dobre, preprosto ne dodaš',
    ],
    note: 'Umetna inteligenca se lahko zmoti ali kaj spregleda. Pregled je zato tvoj del naloge, ne dodatek.',
  },
  {
    id: 'komplet',
    label: 'Komplet',
    Icon: Layers,
    title: 'Organiziraj v komplete',
    text: 'Kartice živijo v kompletih. Vsak komplet ima ime in barvo, kartice pa lahko iščeš, urejaš, brišeš in dodajaš ročno ali iz novega gradiva.',
    points: [
      `Do ${MAX_DECKS_PER_USER} kompletov na račun`,
      'Napredek kompleta vidiš na enem mestu',
      'Izvoz kompleta v besedilno datoteko (.txt)',
    ],
    note: 'Ročno ustvarjanje in urejanje kartic ne porabi kreditov.',
  },
  {
    id: 'vadba',
    label: 'Vadba',
    Icon: Repeat,
    title: 'Vadi in ponovi šibke kartice',
    text: 'Pred vadbo izbereš stopnje znanja, vrste kartic in število kartic. Kartico obrneš in oceniš: »Ne znam«, »Delno znam« ali »Znam«. Na koncu lahko težje kartice ponoviš.',
    points: [
      'Vadba ne porabi kreditov',
      'Vsaka kartica ima stopnjo: Ne znam, Delno znam ali Obvladam',
      'Odgovor »Znam« kartico dvigne, »Ne znam« jo spusti',
    ],
    note: 'Znam ti ne načrtuje ponavljanja po koledarju. Sam izbereš, kaj in kdaj boš vadil/-a.',
  },
  {
    id: 'tutor',
    label: 'Tutor',
    Icon: Bot,
    title: 'Vprašaj tutorja, ko se zatakne',
    text: 'V zavihku Tutor se pogovarjaš z AI tutorjem. Med vadbo ti ob posamezni kartici da namig ali razloži odgovor.',
    points: [
      'Odgovarja v slovenščini, razume Markdown in LaTeX',
      'Vprašanju lahko dodaš sliko; odgovor lahko vsebuje formule in grafe',
      'Kartice predlaga samo na izrecno prošnjo, dodane so po tvoji potrditvi',
      `Sporočilo porabi ${creditsLabel(TUTOR_COST)}`,
    ],
    note: 'Tutor se lahko zmoti. Pomembna dejstva preveri v učbeniku ali pri učitelju.',
  },
  {
    id: 'deljenje',
    label: 'Deljenje',
    Icon: Share2,
    title: 'Deli komplete s sošolci',
    text: 'V možnostih kompleta vneseš e-poštni naslov sošolca. Ko povabilo sprejme, se komplet kopira v njegov račun.',
    points: [
      'Sošolec mora imeti račun v Znam',
      'Kopija vsebuje kartice, ne pa tvojega napredka',
      'Deljenje ne porabi kreditov',
    ],
    note: 'Poznejše spremembe v tvojem kompletu se v kopiji ne pokažejo.',
  },
];

// Interaktiven prikaz celotne poti z ARIA vzorcem »tabs« (puščice, Home, End).
export function Walkthrough() {
  const baseId = useId();
  const [index, setIndex] = useState(0);
  const tabRefs = useRef([]);
  const step = STEPS[index];

  const select = (next, focus = false) => {
    const clamped = (next + STEPS.length) % STEPS.length;
    setIndex(clamped);
    if (focus) tabRefs.current[clamped]?.focus();
  };

  const onKeyDown = (event) => {
    const keys = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: STEPS.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    select(keys[event.key], true);
  };

  return (
    <div className="wt">
      <div className="wt__tabs" role="tablist" aria-label="Koraki učenja z Znamom" onKeyDown={onKeyDown}>
        {STEPS.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${baseId}-tab-${id}`}
            aria-selected={i === index}
            aria-controls={`${baseId}-panel`}
            tabIndex={i === index ? 0 : -1}
            ref={(element) => {
              tabRefs.current[i] = element;
            }}
            className={`wt__tab${i === index ? ' is-active' : ''}`}
            onClick={() => select(i)}
          >
            <span className="wt__tab-num" aria-hidden="true">
              {i + 1}
            </span>
            <span className="wt__tab-label">{label}</span>
            <Icon className="wt__tab-icon" size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div
        className="wt__panel"
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${step.id}`}
        tabIndex={0}
        key={step.id}
      >
        <div className="wt__copy">
          <p className="wt__step">
            Korak {index + 1} od {STEPS.length}
          </p>
          <h3 className="wt__title">{step.title}</h3>
          <p className="wt__text">
            <RichText text={step.text} />
          </p>
          <ul className="wt__points">
            {step.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <p className="wt__note">
            <strong>Dobro je vedeti: </strong>
            {step.note}
          </p>
          <div className="wt__nav">
            <button
              type="button"
              className="btn btn--tertiary btn--sm"
              onClick={() => select(index - 1)}
              disabled={index === 0}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Nazaj
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => select(index + 1)}
              disabled={index === STEPS.length - 1}
            >
              Naprej
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="wt__stage">
          <Mock id={step.id} />
        </div>
      </div>
    </div>
  );
}
