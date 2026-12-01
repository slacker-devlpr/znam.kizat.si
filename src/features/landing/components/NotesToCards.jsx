import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles, TextCursorInput } from 'lucide-react';
import { prefersReducedMotion } from '../router.js';

const NOTE = [
  { text: 'Mitohondriji so ' },
  { text: 'organeli, v katerih poteka celično dihanje', mark: 1 },
  { text: '. Pri njem se energija iz glukoze in kisika shrani v molekule ' },
  { text: 'ATP', mark: 2 },
  { text: '. Mitohondrij obdaja ' },
  { text: 'dvojna membrana', mark: 3 },
  { text: '.' },
];

const CARDS = [
  {
    mark: 1,
    type: 'Enosmerna',
    Icon: ArrowRight,
    front: 'V katerem organelu poteka celično dihanje?',
    back: 'V mitohondriju.',
  },
  {
    mark: 2,
    type: 'Dopolni',
    Icon: TextCursorInput,
    front: 'Energija se pri celičnem dihanju shrani v molekule',
    gap: 'ATP',
  },
  {
    mark: 3,
    type: 'Enosmerna',
    Icon: ArrowRight,
    front: 'Kakšna membrana obdaja mitohondrij?',
    back: 'Dvojna membrana.',
  },
];

// Ponazoritev poti od zapiskov do kartic. Primer je izmišljen; dejanske kartice
// so odvisne od gradiva in jih uporabnik vedno pregleda, preden jih doda.
export function NotesToCards() {
  const rootRef = useRef(null);
  const [done, setDone] = useState(false);
  const timers = useRef([]);

  const later = (fn, ms) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => {
    const el = rootRef.current;
    const clear = () => timers.current.forEach((t) => window.clearTimeout(t));
    if (!el) return clear;
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      setDone(true);
      return clear;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io.disconnect();
          later(() => setDone(true), 600);
        }
      },
      { threshold: 0.45 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clear();
    };
  }, []);

  const toggle = () => {
    if (!done) {
      setDone(true);
      return;
    }
    setDone(false);
    later(() => setDone(true), 500);
  };

  return (
    <div className={`n2c${done ? ' is-done' : ''}`} ref={rootRef}>
      <div className="n2c__notes">
        <p className="n2c__label">Tvoji zapiski</p>
        <p className="n2c__text">
          {NOTE.map((part, i) =>
            part.mark ? (
              <mark className={`n2c__mark n2c__mark--${part.mark}`} key={i}>
                {part.text}
              </mark>
            ) : (
              <span key={i}>{part.text}</span>
            )
          )}
        </p>
        <button type="button" className="btn btn--secondary n2c__btn" onClick={toggle}>
          <Sparkles size={18} strokeWidth={2} aria-hidden="true" />
          {done ? 'Predvajaj znova' : 'Pretvori v kartice'}
        </button>
      </div>

      <span className="n2c__arrow" aria-hidden="true">
        <ArrowRight size={22} strokeWidth={2} />
      </span>

      <div className="n2c__cards" aria-live="polite">
        <p className="n2c__label">Predlagani flashcardi</p>
        {CARDS.map(({ mark, type, Icon, front, back, gap }) => (
          <article className={`n2c__card n2c__card--${mark}`} key={mark}>
            <span className="n2c__type">
              <Icon size={14} strokeWidth={2} aria-hidden="true" />
              {type}
            </span>
            <p className="n2c__front">
              {front}
              {gap && <span className="n2c__gap">{gap}</span>}
            </p>
            {back && <p className="n2c__back">{back}</p>}
          </article>
        ))}
        <p className="n2c__caption">
          Ponazoritev z izmišljenim primerom. Kartice vedno pregledaš in urediš, preden jih dodaš v
          komplet.
        </p>
      </div>
    </div>
  );
}
