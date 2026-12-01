import {
  ArrowRight,
  ArrowRightLeft,
  Camera,
  Check,
  FileText,
  Lightbulb,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  TextCursorInput,
  Upload,
  X,
} from 'lucide-react';

// Ilustrativni, ročno sestavljeni prikazi vmesnika (ne posnetki zaslona).
// Besedila so primeri; oblika sledi dejanskim zaslonom aplikacije.

const TYPE_ICONS = { oneway: ArrowRight, twoway: ArrowRightLeft, cloze: TextCursorInput };
const TYPE_LABELS = { oneway: 'Enosmerna', twoway: 'Dvosmerna', cloze: 'Dopolni' };

function Frame({ label, children }) {
  return (
    <div className="mk" role="img" aria-label={`Ponazoritev: ${label}`}>
      <div className="mk__sheet" aria-hidden="true">
        {children}
      </div>
    </div>
  );
}

function TypeBadge({ type }) {
  const Icon = TYPE_ICONS[type];
  return (
    <span className={`mk__badge mk__badge--${type}`}>
      <Icon size={14} strokeWidth={2} />
      {TYPE_LABELS[type]}
    </span>
  );
}

function Ring({ percent }) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg className="mk__ring" viewBox="0 0 84 84" width="84" height="84">
      <circle cx="42" cy="42" r={radius} className="mk__ring-track" />
      <circle
        cx="42"
        cy="42"
        r={radius}
        className="mk__ring-value"
        strokeDasharray={`${(circumference * percent) / 100} ${circumference}`}
        transform="rotate(-90 42 42)"
      />
      <text x="42" y="48" textAnchor="middle" className="mk__ring-text">
        {percent} %
      </text>
    </svg>
  );
}

function AddSource() {
  return (
    <Frame label="izbira vira gradiva v oknu »Poslikaj ali naloži«">
      <p className="mk__title">Poslikaj ali naloži</p>
      <div className="mk__pair">
        <span className="mk__opt">
          <Camera size={24} strokeWidth={1.75} />
          Poslikaj zapiske
        </span>
        <span className="mk__opt mk__opt--active">
          <Upload size={24} strokeWidth={1.75} />
          Naloži datoteko
        </span>
      </div>
      <div className="mk__file">
        <FileText size={20} strokeWidth={1.75} />
        <span className="mk__file-name">Biologija_celica.pdf</span>
        <span className="mk__chip">PDF</span>
      </div>
      <p className="mk__hint">PDF, Word, PowerPoint ali slika. Največ 20 MB.</p>
      <p className="mk__credit">
        <Sparkles size={15} strokeWidth={1.75} />
        Pretvorba porabi 2 kredita
      </p>
    </Frame>
  );
}

function Review() {
  const rows = [
    { type: 'oneway', front: 'Kaj je mitoza?', back: 'Delitev celice na dve enaki hčerinski celici.', on: true },
    { type: 'cloze', front: 'Dedno snov v jedru imenujemo DNK.', back: 'DNK', on: true },
    { type: 'twoway', front: 'Ribosom', back: 'Organel, kjer nastajajo beljakovine', on: false },
  ];
  return (
    <Frame label="pregled predlaganih kartic pred dodajanjem v komplet">
      <p className="mk__title">Preveri flashcarde</p>
      <p className="mk__hint">Preveri in uredi flashcarde, preden se dodajo v tvoj komplet.</p>
      <ul className="mk__list">
        {rows.map((row) => (
          <li className={`mk__row${row.on ? '' : ' is-off'}`} key={row.front}>
            <span className={`mk__check${row.on ? ' is-on' : ''}`}>
              {row.on && <Check size={14} strokeWidth={3} />}
            </span>
            <span className="mk__row-body">
              <TypeBadge type={row.type} />
              <span className="mk__row-front">{row.front}</span>
              <span className="mk__row-back">{row.back}</span>
            </span>
            <Pencil className="mk__row-edit" size={16} strokeWidth={1.75} />
          </li>
        ))}
      </ul>
      <div className="mk__actions">
        <span className="mk__btn mk__btn--soft">Nazaj</span>
        <span className="mk__btn mk__btn--primary">Dodaj 2</span>
      </div>
    </Frame>
  );
}

function Deck() {
  return (
    <Frame label="komplet s pregledom napredka po stopnjah znanja">
      <div className="mk__deckhead">
        <Ring percent={58} />
        <div>
          <p className="mk__title mk__title--tight">Celica in dedovanje</p>
          <p className="mk__hint">18 flashcardov</p>
        </div>
      </div>
      <div className="mk__levels">
        <span className="mk__level mk__level--poor">
          <X size={14} strokeWidth={2.25} />4 Ne znam
        </span>
        <span className="mk__level mk__level--ok">
          <RefreshCw size={14} strokeWidth={2.25} />6 Delno znam
        </span>
        <span className="mk__level mk__level--well">
          <Check size={14} strokeWidth={2.25} />8 Obvladam
        </span>
      </div>
      <ul className="mk__list mk__list--plain">
        <li className="mk__row">
          <span className="mk__row-body">
            <span className="mk__row-front">Kaj je mitoza?</span>
            <span className="mk__row-back">Delitev celice na dve enaki hčerinski celici.</span>
          </span>
        </li>
        <li className="mk__row">
          <span className="mk__row-body">
            <span className="mk__row-front">Ribosom</span>
            <span className="mk__row-back">Organel, kjer nastajajo beljakovine</span>
          </span>
        </li>
      </ul>
      <span className="mk__btn mk__btn--primary mk__btn--block">
        <Play size={16} strokeWidth={2.25} />
        Vadi
      </span>
    </Frame>
  );
}

function Practice() {
  return (
    <Frame label="vadbena kartica in tri možnosti ocene znanja">
      <div className="mk__flash">
        <p className="mk__eyebrow">Priklic iz spomina</p>
        <p className="mk__flash-text">V katerem organelu poteka celično dihanje?</p>
        <p className="mk__hint">Dotakni se kartice za odgovor.</p>
      </div>
      <p className="mk__hint mk__hint--center">Kako dobro poznaš odgovor?</p>
      <div className="mk__answers">
        <span className="mk__ans mk__ans--poor">
          <X size={18} strokeWidth={2.25} />
          Ne znam
        </span>
        <span className="mk__ans mk__ans--ok">
          <RefreshCw size={18} strokeWidth={2.25} />
          Delno znam
        </span>
        <span className="mk__ans mk__ans--well">
          <Check size={18} strokeWidth={2.25} />
          Znam
        </span>
      </div>
    </Frame>
  );
}

function Tutor() {
  return (
    <Frame label="pogovor z AI tutorjem z odgovorom in predlogi nadaljnjih vprašanj">
      <div className="mk__chat">
        <p className="mk__bubble mk__bubble--user">Zakaj mitohondrij potrebuje dvojno membrano?</p>
        <div className="mk__bubble mk__bubble--tutor">
          <p>
            Notranja membrana je nagubana v <strong>kriste</strong>. S tem se poveča površina, na
            kateri nastaja ATP. Zunanja membrana mitohondrij loči od citoplazme.
          </p>
        </div>
        <div className="mk__chips">
          <span className="mk__suggest">
            <Lightbulb size={14} strokeWidth={2} />
            Razloži s primerom
          </span>
          <span className="mk__suggest">
            <Lightbulb size={14} strokeWidth={2} />
            Naredi mi komplet kartic iz te snovi.
          </span>
        </div>
      </div>
      <div className="mk__composer">
        <span>Vprašaj svojega tutorja …</span>
        <Send size={18} strokeWidth={1.75} />
      </div>
      <p className="mk__credit">
        <Sparkles size={15} strokeWidth={1.75} />
        Sporočilo porabi 1 kredit
      </p>
    </Frame>
  );
}

function Share() {
  return (
    <Frame label="deljenje kompleta s sošolcem prek e-poštnega naslova">
      <p className="mk__title">Deli z sošolci</p>
      <p className="mk__hint">
        Vnesi e-poštni naslov sošolca. Ko bo povabilo sprejel, se bo komplet dodal v njegov račun.
      </p>
      <div className="mk__field">
        <span className="mk__field-label">E-poštni naslov</span>
        <span className="mk__input">ime.priimek@primer.si</span>
      </div>
      <span className="mk__btn mk__btn--primary mk__btn--block">Pošlji povabilo</span>
      <p className="mk__note">
        <Check size={16} strokeWidth={2.25} />
        Sošolec povabilo sprejme in dobi svojo kopijo kompleta.
      </p>
    </Frame>
  );
}

const MOCKS = {
  gradivo: AddSource,
  pregled: Review,
  komplet: Deck,
  vadba: Practice,
  tutor: Tutor,
  deljenje: Share,
};

export function Mock({ id }) {
  const Component = MOCKS[id];
  return Component ? <Component /> : null;
}

export { Deck as DeckMock, Review as ReviewMock, Tutor as TutorMock, Practice as PracticeMock };
