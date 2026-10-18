import { useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { ProgressBar } from '../components/ProgressBar.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { shuffle } from '../lib/utils.js';

// Gumbi za odgovor: 'know' (Obvladam), 'kinda' (Delno znam), 'dont' (Ne znam).
const ANSWERS = {
  know: { label: 'Obvladam', icon: Check, cls: 'well' },
  kinda: { label: 'Delno znam', icon: RefreshCw, cls: 'ok' },
  dont: { label: 'Ne znam', icon: X, cls: 'poor' },
};

const PRAISES = [
  'Odlično!',
  'Bravo!',
  'Lepo opravljeno!',
  'Še en komplet osvojen!',
  'Znanje raste!',
  'Korak naprej!',
  'Misija opravljena!',
  'Vrhunsko!',
  'Tako se dela!',
  'Napredek šteje!',
  'Čestitke!',
  'Level up!',
  'Dobro ti gre!',
  'Komplet zaključen!',
  'Nadaljuj tako!',
  'Čista zmaga!',
  'Mojstrsko!',
  'To je to!',
  'Vsaka ponovitev šteje!',
  'Še en korak bližje cilju!',
  'Super opravljeno!',
  'Učenje se obrestuje!',
  'Lep napredek!',
  'Tvoj trud šteje!',
  'GG!',
  'Fantastično!',
  'Pa si ga!',
  'Vedno boljše!',
  'Zakon!',
  'Gremo naprej!',
];

export function PracticePage({ deck, onExit, onComplete }) {
  const [queue, setQueue] = useState(() => shuffle(deck.cards).map((c) => ({ card: c, showing: 1 })));
  const [scores, setScores] = useState(() => {
    const s = {};
    for (const c of deck.cards) s[c.id] = c.score ?? 0;
    return s;
  });
  const [answered, setAnswered] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [finished, setFinished] = useState(false);
  const [praise, setPraise] = useState('');
  const [stats, setStats] = useState({ up: 0, down: 0, same: 0 });
  const [confirmExit, setConfirmExit] = useState(false);

  const current = queue[0];
  const totalShowings = answered + queue.length;
  const progress = finished ? 100 : totalShowings ? Math.round((answered / totalShowings) * 100) : 0;

  const flip = () => {
    if (leaving || finished || flipped) return;
    setFlipped(true);
  };

  const answer = (kind) => {
    if (!flipped || leaving || finished || !current) return;
    const { card, showing } = current;

    const cur = scores[card.id] ?? 0;
    const next =
      kind === 'know'
        ? Math.min(3, cur + 1)
        : kind === 'kinda'
          ? Math.max(0, cur - 1)
          : 0;
    const nextScores = { ...scores, [card.id]: next };

    const requeue = showing === 1 && kind !== 'know';
    const rest = queue.slice(1);
    const willFinish = rest.length === 0 && !requeue;

    setScores(nextScores);
    setLeaving(true);

    window.setTimeout(() => {
      setAnswered((n) => n + 1);
      if (willFinish) {
        let up = 0;
        let down = 0;
        let same = 0;
        for (const c of deck.cards) {
          const before = c.score ?? 0;
          const after = nextScores[c.id] ?? before;
          if (after > before) up += 1;
          else if (after < before) down += 1;
          else same += 1;
        }
        setStats({ up, down, same });
        setPraise(PRAISES[Math.floor(Math.random() * PRAISES.length)]);
        setFinished(true);
        onComplete(nextScores);
      } else {
        setQueue(requeue ? [...rest, { card, showing: 2 }] : rest);
        setFlipped(false);
        setLeaving(false);
      }
    }, 220);
  };

  const confirmEarlyExit = () => {
    setConfirmExit(false);
    if (answered > 0) onComplete(scores);
    onExit();
  };

  if (finished) {
    return (
      <div className="practice">
        <div className="practice-done">
          <span className="practice-done__icon" aria-hidden="true">
            <Check size={40} strokeWidth={2} />
          </span>
          <h1 className="practice-done__title">{praise}</h1>
          <p className="practice-done__sub">Vadba je končana.</p>
          <div className="practice-done__stats">
            <div className="practice-stat practice-stat--up">
              <span className="practice-stat__value">{stats.up}</span>
              <span className="practice-stat__label">Napredovalo</span>
            </div>
            <div className="practice-stat practice-stat--down">
              <span className="practice-stat__value">{stats.down}</span>
              <span className="practice-stat__label">Nazadovalo</span>
            </div>
            <div className="practice-stat practice-stat--same">
              <span className="practice-stat__value">{stats.same}</span>
              <span className="practice-stat__label">Nespremenjeno</span>
            </div>
          </div>
          <button type="button" className="btn btn--primary btn--full" onClick={onExit}>
            Nadaljuj
          </button>
        </div>
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="practice">
      <header className="practice__top">
        <button
          type="button"
          className="icon-btn"
          onClick={() => setConfirmExit(true)}
          aria-label="Končaj vadbo"
        >
          <X size={24} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="practice__progress">
          <ProgressBar value={progress} />
        </div>
        <span className="practice__count">
          {answered} / {totalShowings}
        </span>
      </header>

      <div className="practice__stage">
        <div
          className={`practice-card${leaving ? ' practice-card--leaving' : ''}`}
          key={`${current.card.id}-${current.showing}`}
        >
          <button
            type="button"
            className={`card3d${flipped ? ' card3d--flipped' : ''}`}
            onClick={flip}
            aria-label="Pokaži odgovor"
          >
            <span className="card3d__inner">
              <span className="card3d__face card3d__face--front">
                <span className="card3d__text">{current.card.front}</span>
              </span>
              <span className="card3d__face card3d__face--back">
                <span className="card3d__text">{current.card.back}</span>
              </span>
            </span>
          </button>
        </div>
      </div>

      <p className="practice__hint">
        {flipped ? 'Kako dobro poznaš odgovor?' : 'Dotakni se kartice za odgovor.'}
      </p>

      <footer className={`practice__actions${flipped ? ' practice__actions--visible' : ''}`}>
        {Object.keys(ANSWERS).map((kind) => {
          const a = ANSWERS[kind];
          const Icon = a.icon;
          return (
            <button
              key={kind}
              type="button"
              className={`practice-btn practice-btn--${a.cls}`}
              disabled={leaving}
              onClick={() => answer(kind)}
            >
              <Icon size={22} strokeWidth={2} aria-hidden="true" />
              <span>{a.label}</span>
            </button>
          );
        })}
      </footer>

      {confirmExit && (
        <Dialog
          title="Končaj vadbo?"
          description="Tvoj napredek do zdaj se shrani, flashcardi pa dobijo nov nivo."
          confirmLabel="Končaj"
          cancelLabel="Nadaljuj z vadbo"
          onConfirm={confirmEarlyExit}
          onCancel={() => setConfirmExit(false)}
        />
      )}
    </div>
  );
}
