import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CircleQuestionMark, Minus, RefreshCw, Undo2, X } from 'lucide-react';
import { ProgressBar } from '../components/ProgressBar.jsx';
import { CardTutorSheet } from '../components/CardTutorSheet.jsx';
import { Dialog } from '../../shared/components/Dialog.jsx';
import { Markdown } from '../../tutor/components/Markdown.jsx';
import { ClozeText } from '../../shared/components/ClozeText.jsx';
import { shuffle } from '../../shared/lib/utils.js';
import { playUiSound } from '../../shared/lib/sounds.js';
import { CARD_TUTOR_COST } from '../lib/cardTutor.js';
import { buildRetryCards, nextPracticeScore } from '../lib/practice.js';
import { DEFAULT_DECK_COLOR } from '../../../../../shared/deckColors.js';

const ANSWERS = {
  know: { label: 'Znam', icon: Check, cls: 'well' },
  kinda: { label: 'Delno znam', icon: RefreshCw, cls: 'ok' },
  dont: { label: 'Ne znam', icon: X, cls: 'poor' },
};

const RESULTS = [
  { kind: 'know', cls: 'up', Icon: ArrowUp, label: 'Napredovalo' },
  { kind: 'kinda', cls: 'same', Icon: Minus, label: 'Ostalo enako' },
  { kind: 'dont', cls: 'down', Icon: ArrowDown, label: 'Poslabšalo' },
];

const DONE_MESSAGES = {
  perfect: ['Odlično', 'Popolno', 'Brez napake'],
  good: ['Bravo', 'Lepo opravljeno', 'Super'],
  neutral: ['Dobro ti gre', 'Nadaljuj tako', 'Korak naprej'],
  tough: ['Vaja dela mojstra', 'Vsak začetek je težek', 'Ne obupaj'],
};

function scoreMessage({ up, down, same }) {
  const total = up + down + same;
  if (total === 0) return 'Vadba končana';

  let tier;
  if (down === 0 && up > 0) tier = 'perfect';
  else if (up > down) tier = 'good';
  else if (up === down) tier = 'neutral';
  else tier = 'tough';

  const messages = DONE_MESSAGES[tier];
  return messages[Math.floor(Math.random() * messages.length)];
}

const CONFETTI_COLORS = ['var(--accent)', 'var(--success)', '#f6c343', 'var(--accent-hover)'];

const CONFETTI = Array.from({ length: 18 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 18 + (i % 3) * 0.28;
  const dist = 64 + ((i * 17) % 48);
  const round = i % 4 === 0;
  const w = round ? 8 : 6 + (i % 3);
  const h = round ? 8 : 11 + (i % 5);
  return {
    id: i,
    tx: `${(Math.cos(angle) * dist).toFixed(1)}px`,
    ty: `${(Math.sin(angle) * dist - 16).toFixed(1)}px`,
    rot: `${(i * 53 + 40) % 360}deg`,
    delay: `${(i % 4) * 40}ms`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    width: `${w}px`,
    height: `${h}px`,
    round,
  };
});

function CountUp({ value, delay = 0 }) {
  const [display, setDisplay] = useState(0);
  const previousDisplay = useRef(0);
  useEffect(() => {
    if (display > previousDisplay.current) playUiSound('count');
    previousDisplay.current = display;
  }, [display]);

  useEffect(() => {
    let raf;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      const start = performance.now();
      const duration = 650;
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplay(Math.round(eased * value));
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, delay]);
  return display;
}

// Minimalen gumb za pomoč tutorja v zgornjem kotu kartice (vprašaj). Gumb je
// del vsake strani kartice, zato se obrne skupaj z njo, prikaže pa se le na
// vidni strani. Pogovor se naveže na stran, ki jo učenec trenutno gleda.
function TutorButton({ disabled, onOpen }) {
  return (
    <button
      type="button"
      className="icon-btn icon-btn--small practice__tutor"
      onClick={onOpen}
      disabled={disabled}
      aria-label={`Pomoč tutorja (${CARD_TUTOR_COST} kredit)`}
    >
      <CircleQuestionMark size={20} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

export function PracticePage(props) {
  const [retry, setRetry] = useState(null);

  return (
    <PracticeSession
      {...props}
      key={retry?.round ?? 0}
      deck={retry ? { ...props.deck, cards: retry.cards } : props.deck}
      onRetry={(cards) => setRetry((previous) => ({
        cards,
        round: (previous?.round ?? 0) + 1,
      }))}
    />
  );
}

function PracticeSession({
  deck,
  onExit,
  onComplete,
  onRetry,
  tokens,
  nextTopUpHours,
  onTokensChange,
}) {
  const [queue, setQueue] = useState(() =>
    shuffle(deck.cards).map((card) => ({
      card,
      showing: 1,
      reverse: card.type === 'twoway' && Math.random() < 0.5,
    }))
  );
  const [scores, setScores] = useState(() => {
    const s = {};
    for (const c of deck.cards) s[c.id] = c.score ?? 0;
    return s;
  });
  const [answered, setAnswered] = useState(0);
  const [streak, setStreak] = useState(0);
  const [endingStreak, setEndingStreak] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [endingEarly, setEndingEarly] = useState(false);
  const [finished, setFinished] = useState(false);
  const [morphOrigins, setMorphOrigins] = useState(null);
  const [praise, setPraise] = useState('');
  const [stats, setStats] = useState({ up: 0, down: 0, same: 0 });
  const [saveStatus, setSaveStatus] = useState('idle');
  const [lastAnswer, setLastAnswer] = useState(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  // Pogovor s tutorjem ostane shranjen, dokler je vidna ista stran kartice.
  const [tutorSession, setTutorSession] = useState(null);
  const reviewedCards = useRef(new Set());
  const completionRecorded = useRef(false);
  const answerRefs = useRef({});
  const resultRefs = useRef({});
  const morphRefs = useRef({});
  const answerTimer = useRef(null);
  const completionTimer = useRef(null);
  const exitTimer = useRef(null);

  useEffect(() => () => {
    window.clearTimeout(answerTimer.current);
    window.clearTimeout(completionTimer.current);
    window.clearTimeout(exitTimer.current);
  }, []);

  const exitToApp = () => {
    if (exiting) return;
    playUiSound('navigate');
    setExiting(true);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    exitTimer.current = window.setTimeout(onExit, reducedMotion ? 0 : 220);
  };

  useLayoutEffect(() => {
    if (!finished || !morphOrigins) return undefined;
    const targets = Object.keys(ANSWERS).map((kind) => ({
      kind,
      element: resultRefs.current[kind],
      movingButton: morphRefs.current[kind],
      rect: resultRefs.current[kind]?.getBoundingClientRect(),
    }));
    if (targets.some(({ movingButton, rect }) => !movingButton || !rect || !rect.width || !rect.height)) {
      setMorphOrigins(null);
      return undefined;
    }

    const animations = targets.flatMap(({ kind, element, movingButton, rect: target }, index) => {
      const origin = morphOrigins[kind];
      const delay = index * 35;
      const handoff = { duration: 1400, delay, easing: 'steps(1, end)', fill: 'both' };
      return [
        movingButton.animate(
          [
            {
              left: `${origin.left}px`,
              top: `${origin.top}px`,
              width: `${origin.width}px`,
            },
            {
              left: `${target.left}px`,
              top: `${target.top}px`,
              width: `${target.width}px`,
            },
          ],
          { duration: 1050, delay, easing: 'cubic-bezier(0.45, 0, 0.2, 1)', fill: 'both' }
        ),
        movingButton.animate(
          [
            { height: `${origin.height}px` },
            { height: `${target.height}px`, borderRadius: getComputedStyle(element).borderRadius },
          ],
          { duration: 350, delay: delay + 850, easing: 'ease-in-out', fill: 'forwards' }
        ),
        movingButton.animate([{ opacity: 1 }, { opacity: 0 }], handoff),
        element.animate([{ opacity: 0 }, { opacity: 1 }], handoff),
        movingButton.animate(
          [
            { borderColor: getComputedStyle(movingButton).borderColor, borderWidth: getComputedStyle(movingButton).borderWidth },
            { borderColor: 'transparent', borderWidth: '0px' },
          ],
          { duration: 350, delay: delay + 900, easing: 'ease-in-out', fill: 'forwards' }
        ),
        ...Array.from(movingButton.querySelectorAll('.practice-morph__answer'), (part) =>
          part.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 350, delay: delay + 850, easing: 'ease-in-out', fill: 'forwards',
          })
        ),
        movingButton.querySelector('.practice-morph__result').animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 350, delay: delay + 950, easing: 'ease-in-out', fill: 'forwards',
        }),
      ];
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [finished, morphOrigins]);

  const current = queue[0];

  const totalShowings = answered + queue.length;
  const progress =
    finished || completing
      ? 100
      : totalShowings
        ? Math.round((answered / totalShowings) * 100)
        : 0;

  const flip = () => {
    if (leaving || endingEarly || finished || flipped) return;
    playUiSound('flip');
    setFlipped(true);
  };

  // Ključ pove, h kateri kartici in strani sodi pogovor s tutorjem.
  const tutorKey = current
    ? `${current.card.id}-${current.showing}-${flipped ? 'revealed' : 'hidden'}`
    : '';

  // Odpri pomoč tutorja. Dokler gleda isto stran kartice, se pogovor nadaljuje;
  // po obračanju kartice (ali na drugi kartici) se začne nov pogovor.
  const openTutor = () => {
    if (leaving || endingEarly || !current) return;
    setTutorSession((prev) =>
      prev && prev.key === tutorKey ? prev : { key: tutorKey, messages: [], sending: false }
    );
    setTutorOpen(true);
  };

  // Sporočila pogovora hranimo zunaj plošče, da pogovor preživi zaprtje plošče.
  const updateTutorMessages = (next) => {
    const key = tutorSession?.key;
    setTutorSession((prev) =>
      prev?.key === key ? { ...prev, messages: typeof next === 'function' ? next(prev.messages) : next } : prev
    );
  };
  const updateTutorSending = (sending) => {
    const key = tutorSession?.key;
    setTutorSession((prev) => prev?.key === key ? { ...prev, sending } : prev);
  };

  const finish = (nextScores, shouldPersist = true, mode = 'early') => {
    let up = 0;
    let down = 0;
    let same = 0;
    for (const c of deck.cards.filter((card) => reviewedCards.current.has(card.id))) {
      const before = c.score ?? 0;
      const after = nextScores[c.id] ?? before;
      if (after > before) up += 1;
      else if (after < before) down += 1;
      else same += 1;
    }
    setStats({ up, down, same });
    setPraise(scoreMessage({ up, down, same }));
    if (shouldPersist) {
      setSaveStatus('saving');
      Promise.resolve()
        .then(() => onComplete(nextScores, { countPractice: !completionRecorded.current }))
        .then((saved) => {
          if (saved === true) completionRecorded.current = true;
          setSaveStatus(saved === true ? 'saved' : 'error');
        })
        .catch((error) => {
          console.warn('Could not save practice progress.', error);
          setSaveStatus('error');
        });
    }
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (mode === 'early') {
      setEndingEarly(true);
      completionTimer.current = window.setTimeout(() => {
        playUiSound('complete');
        setFinished(true);
      }, reducedMotion ? 0 : 500);
      return;
    }

    setCompleting(true);
    completionTimer.current = window.setTimeout(() => {
      const origins = Object.fromEntries(
        Object.keys(ANSWERS).map((kind) => [kind, answerRefs.current[kind]?.getBoundingClientRect()])
      );
      if (
        !reducedMotion &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
        Object.values(origins).every((rect) => rect && rect.width && rect.height) &&
        Element.prototype.animate
      ) {
        setMorphOrigins(origins);
      }
      playUiSound(up > down ? 'success' : 'complete');
      setFinished(true);
    }, reducedMotion ? 200 : 760);
  };

  const answer = (kind) => {
    if (!flipped || leaving || endingEarly || finished || !current) return;
    const { card, showing } = current;

    playUiSound(kind);
    setTutorOpen(false);

    const cur = scores[card.id] ?? 0;
    const next = nextPracticeScore(cur, kind, card.score ?? 0);
    const nextScores = { ...scores, [card.id]: next };
    setLastAnswer({
      queue,
      scores,
      answered,
      streak,
      endingStreak,
      reviewedCards: new Set(reviewedCards.current),
    });
    reviewedCards.current.add(card.id);

    const requeue = showing === 1 && kind !== 'know';
    const rest = queue.slice(1);
    const willFinish = rest.length === 0 && !requeue;

    setScores(nextScores);
    setEndingStreak(kind !== 'know' && streak >= 2 ? streak : 0);
    setStreak((n) => (kind === 'know' ? n + 1 : 0));
    setLeaving(true);

    if (willFinish) {
      finish(nextScores, true, 'complete');
      return;
    }

    answerTimer.current = window.setTimeout(() => {
      setAnswered((n) => n + 1);
      setQueue(requeue ? [...rest, { card, showing: 2, reverse: current.reverse }] : rest);
      setFlipped(false);
      setLeaving(false);
    }, 220);
  };

  const confirmEarlyExit = () => {
    window.clearTimeout(answerTimer.current);
    setConfirmExit(false);
    finish(scores, reviewedCards.current.size > 0 || completionRecorded.current);
  };

  const undoAnswer = () => {
    if (!lastAnswer || (leaving && !finished) || (finished && saveStatus !== 'saved')) return;
    window.clearTimeout(answerTimer.current);
    window.clearTimeout(completionTimer.current);
    setQueue(lastAnswer.queue);
    setScores(lastAnswer.scores);
    setAnswered(lastAnswer.answered);
    setStreak(lastAnswer.streak);
    setEndingStreak(lastAnswer.endingStreak);
    reviewedCards.current = lastAnswer.reviewedCards;
    setLastAnswer(null);
    setFlipped(true);
    setLeaving(false);
    setCompleting(false);
    setEndingEarly(false);
    setFinished(false);
    setMorphOrigins(null);
    setSaveStatus('idle');
    setTutorOpen(false);
    setTutorSession(null);
  };

  const goBack = () => {
    if (leaving || endingEarly || finished) return;
    if (flipped) {
      playUiSound('flip');
      setFlipped(false);
      setTutorOpen(false);
      return;
    }
    undoAnswer();
  };

  if (finished) {
    const retryCards = buildRetryCards(deck.cards, reviewedCards.current, scores);
    return (
      <div className="practice" data-deck-color={deck.color || DEFAULT_DECK_COLOR}>
        <div className={`practice-done${morphOrigins ? ' practice-done--morphing' : ''}${endingEarly ? ' practice-done--early' : ''}${exiting ? ' practice-done--exiting' : ''}`}>
          <div className={`practice-done__burst${morphOrigins ? ' practice-done__burst--morphing' : ''}`} aria-hidden="true">
            {!endingEarly && CONFETTI.map((c) => (
              <span
                key={c.id}
                className={`practice-confetti${c.round ? ' practice-confetti--round' : ''}`}
                style={{
                  '--tx': c.tx,
                  '--ty': c.ty,
                  '--rot': c.rot,
                  '--delay': c.delay,
                  '--color': c.color,
                  width: c.width,
                  height: c.height,
                }}
              />
            ))}
            <svg className="practice-done__ring" viewBox="0 0 96 96" focusable="false">
              <circle className="practice-done__ring-bg" cx="48" cy="48" r="42" />
              <circle className="practice-done__ring-arc" cx="48" cy="48" r="42" />
              <path className="practice-done__ring-check" d="M31 49 L43 61 L65 35" />
            </svg>
          </div>
          <h1 className="practice-done__title">{praise}</h1>
          <div className={`practice-done__stats${morphOrigins ? ' practice-done__stats--morphing' : ''}`}>
            {RESULTS.map(({ kind, cls, Icon, label }) => (
              <div
                className={`practice-stat practice-stat--${cls}`}
                key={kind}
                ref={(element) => { resultRefs.current[kind] = element; }}
              >
                <span className="practice-stat__result">
                  <span className="practice-stat__value">
                    <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
                    <CountUp value={stats[cls]} delay={morphOrigins ? 1550 : endingEarly ? 250 : 0} />
                  </span>
                  <span className="practice-stat__label">{label}</span>
                </span>
              </div>
            ))}
          </div>
          <div className="practice-done__cta">
            {retryCards.length > 0 && (
              <>
                <button
                  type="button"
                  className="btn btn--full practice-done__retry"
                  disabled={saveStatus === 'error'}
                  aria-disabled={saveStatus !== 'saved'}
                  onClick={() => {
                    if (saveStatus === 'saved') onRetry(retryCards);
                  }}
                >
                  Ponovi težje kartice
                </button>
              </>
            )}
            {lastAnswer && (
              <button
                type="button"
                className="btn btn--tertiary btn--full practice-done__undo"
                disabled={saveStatus === 'error'}
                aria-disabled={saveStatus !== 'saved'}
                onClick={undoAnswer}
              >
                <Undo2 size={18} strokeWidth={1.75} aria-hidden="true" />
                Razveljavi zadnji odgovor
              </button>
            )}
            {saveStatus === 'error' && (
              <p className="practice-done__save-status" role="status">Napredka ni bilo mogoče shraniti. Ponovi vadbo pozneje.</p>
            )}
            <button
              type="button"
              className="btn btn--primary btn--full"
              disabled={exiting}
              onClick={exitToApp}
            >
              Nadaljuj
            </button>
          </div>
        </div>
        {morphOrigins && (
          <div className="practice-morph" aria-hidden="true">
            {RESULTS.map(({ kind, cls, Icon: ResultIcon, label }) => {
              const answer = ANSWERS[kind];
              const AnswerIcon = answer.icon;
              const origin = morphOrigins[kind];
              return (
                <button
                  type="button"
                  className={`practice-btn practice-btn--${answer.cls} practice-stat--${cls} practice-morph__button`}
                  key={kind}
                  ref={(element) => { morphRefs.current[kind] = element; }}
                  style={{
                    left: origin.left,
                    top: origin.top,
                    width: origin.width,
                    height: origin.height,
                  }}
                  disabled
                  tabIndex={-1}
                >
                  <AnswerIcon className="practice-morph__answer" size={22} strokeWidth={2} />
                  <span className="practice-morph__answer">{answer.label}</span>
                  <span className="practice-morph__result">
                    <span className="practice-stat__result">
                      <span className="practice-stat__value">
                        <ResultIcon size={18} strokeWidth={2.2} />
                        0
                      </span>
                      <span className="practice-stat__label">{label}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  if (!current) return null;

  const isCloze = current.card.type === 'cloze';
  const prompt = current.reverse ? current.card.back : current.card.front;
  const answerText = current.reverse ? current.card.front : current.card.back;

  return (
    <div className={`practice${completing ? ' practice--completing' : ''}${endingEarly ? ' practice--ending-early' : ''}`} data-deck-color={deck.color || DEFAULT_DECK_COLOR}>
      <header className="practice__top">
        <button
          type="button"
          className="icon-btn practice__exit"
          onClick={() => setConfirmExit(true)}
          disabled={completing || endingEarly}
          aria-label="Končaj vadbo"
        >
          <X size={24} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <div className="practice__progress">
          <ProgressBar
            value={progress}
            streak={streak}
            endingStreak={endingStreak}
            onStreakEnd={() => setEndingStreak(0)}
          />
        </div>
        <button
          type="button"
          className={`icon-btn practice__undo${flipped || lastAnswer ? '' : ' practice__undo--unavailable'}`}
          aria-label={flipped ? 'Nazaj na vprašanje' : 'Razveljavi zadnji odgovor'}
          title={flipped ? 'Nazaj na vprašanje' : 'Razveljavi zadnji odgovor'}
          disabled={(!flipped && !lastAnswer) || leaving || endingEarly}
          onClick={goBack}
        >
          <Undo2 size={21} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="practice__count">
          {answered + (completing ? 1 : 0)} / {totalShowings}
        </span>
      </header>

      <div className="practice__stage">
        <div
          className={`practice-card${leaving ? ' practice-card--leaving' : ''}`}
          key={`${current.card.id}-${current.showing}`}
        >
          <div className={`card3d${flipped ? ' card3d--flipped' : ''}`}>
            <div className="card3d__inner">
              <div className="card3d__face card3d__face--front">
                {!flipped && (
                  <>
                    <button
                      type="button"
                      className="card3d__flip"
                      onClick={flip}
                      disabled={endingEarly}
                      aria-label="Pokaži odgovor"
                    />
                    <TutorButton disabled={leaving || endingEarly} onOpen={openTutor} />
                  </>
                )}
                <span className="card3d__eyebrow">
                  {isCloze
                    ? 'Dopolni manjkajoči del'
                    : current.reverse
                      ? 'Poišči pojem'
                      : 'Priklic iz spomina'}
                </span>
                <div className="card3d__text">
                  {isCloze ? (
                    <ClozeText
                      variant="card"
                      sentence={current.card.front}
                      answer={current.card.back}
                      blankClassName="cloze-gap"
                      answerClassName="cloze-answer"
                    />
                  ) : (
                    <Markdown variant="card">{prompt}</Markdown>
                  )}
                </div>
              </div>
              <div className="card3d__face card3d__face--back">
                {flipped && <TutorButton disabled={leaving || endingEarly} onOpen={openTutor} />}
                <span className="card3d__eyebrow">
                  {isCloze ? 'Pravilen odgovor' : 'Odgovor'}
                </span>
                <div className="card3d__text">
                  {isCloze ? (
                    <ClozeText
                      variant="card"
                      sentence={current.card.front}
                      answer={current.card.back}
                      reveal
                      blankClassName="cloze-gap"
                      answerClassName="cloze-answer"
                    />
                  ) : (
                    <Markdown variant="card">{answerText}</Markdown>
                  )}
                </div>
              </div>
            </div>
          </div>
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
              ref={(element) => { answerRefs.current[kind] = element; }}
              type="button"
              className={`practice-btn practice-btn--${a.cls}`}
              data-sound="none"
              disabled={leaving || endingEarly}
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
          dataDeckColor={deck.color || DEFAULT_DECK_COLOR}
          onConfirm={confirmEarlyExit}
          onCancel={() => setConfirmExit(false)}
        />
      )}

      {tutorOpen && tutorSession && (
        <CardTutorSheet
          key={tutorSession.key}
          deckName={deck.name}
          card={current.card}
          reverse={current.reverse}
          revealed={flipped}
          dataDeckColor={deck.color || DEFAULT_DECK_COLOR}
          tokens={tokens}
          nextTopUpHours={nextTopUpHours}
          onTokensChange={onTokensChange}
          messages={tutorSession.messages}
          onMessagesChange={updateTutorMessages}
          sending={tutorSession.sending}
          onSendingChange={updateTutorSending}
          onClose={() => setTutorOpen(false)}
        />
      )}
    </div>
  );
}
