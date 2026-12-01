import { useState } from 'react';
import { ArrowRight, ArrowRightLeft, Eye, RotateCcw, TextCursorInput } from 'lucide-react';

// Tri vrste kartic z majhnimi interaktivnimi primeri (enako kot v aplikaciji).
function OneWay() {
  const [shown, setShown] = useState(false);
  return (
    <div className="ct__demo">
      <p className="ct__eyebrow">{shown ? 'Odgovor' : 'Priklic iz spomina'}</p>
      <p className="ct__face">{shown ? 'Leta 1789.' : 'Kdaj se je začela francoska revolucija?'}</p>
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setShown((s) => !s)}>
        {shown ? <RotateCcw size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        {shown ? 'Nazaj na vprašanje' : 'Pokaži odgovor'}
      </button>
    </div>
  );
}

function TwoWay() {
  const [reverse, setReverse] = useState(false);
  const [shown, setShown] = useState(false);
  const term = 'Ribosom';
  const meaning = 'Organel, v katerem nastajajo beljakovine.';
  const flip = () => {
    setReverse((r) => !r);
    setShown(false);
  };
  return (
    <div className="ct__demo">
      <p className="ct__eyebrow">{reverse ? 'Poišči pojem' : 'Priklic iz spomina'}</p>
      <p className="ct__face">{shown ? (reverse ? term : meaning) : reverse ? meaning : term}</p>
      <div className="ct__row">
        <button type="button" className="btn btn--secondary btn--sm" onClick={() => setShown((s) => !s)}>
          <Eye size={16} aria-hidden="true" />
          {shown ? 'Skrij odgovor' : 'Pokaži odgovor'}
        </button>
        <button type="button" className="btn btn--tertiary btn--sm" onClick={flip}>
          <ArrowRightLeft size={16} aria-hidden="true" />
          Obrni smer
        </button>
      </div>
    </div>
  );
}

function Cloze() {
  const [shown, setShown] = useState(false);
  return (
    <div className="ct__demo">
      <p className="ct__eyebrow">{shown ? 'Pravilen odgovor' : 'Dopolni manjkajoči del'}</p>
      <p className="ct__face">
        Pri fotosintezi se sprošča{' '}
        <span className="ct__nowrap">
          <span className={`ct__gap${shown ? ' is-shown' : ''}`}>{shown ? 'kisik' : '\u00a0'}</span>.
        </span>
      </p>
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setShown((s) => !s)}>
        <Eye size={16} aria-hidden="true" />
        {shown ? 'Skrij odgovor' : 'Pokaži odgovor'}
      </button>
    </div>
  );
}

const TYPES = [
  {
    id: 'oneway',
    label: 'Enosmerna',
    Icon: ArrowRight,
    text: 'Vprašanje na eni strani, odgovor na drugi. Primerna za dejstva, definicije in postopke.',
    Demo: OneWay,
  },
  {
    id: 'twoway',
    label: 'Dvosmerna',
    Icon: ArrowRightLeft,
    text: 'Pojem in kratka razlaga, ki ju vadiš v obe smeri: včasih iščeš razlago, včasih pojem.',
    Demo: TwoWay,
  },
  {
    id: 'cloze',
    label: 'Dopolni',
    Icon: TextCursorInput,
    text: 'Stavek z manjkajočim delom. Dobra za besedišče, formulacije in pojme v kontekstu.',
    Demo: Cloze,
  },
];

export function CardTypes() {
  return (
    <div className="ct">
      {TYPES.map(({ id, label, Icon, text, Demo }) => (
        <article className="ct__item" key={id} data-reveal>
          <header className="ct__head">
            <span className={`ct__icon ct__icon--${id}`} aria-hidden="true">
              <Icon size={20} strokeWidth={2} />
            </span>
            <h3 className="ct__title">{label}</h3>
          </header>
          <p className="ct__text">{text}</p>
          <Demo />
        </article>
      ))}
    </div>
  );
}
