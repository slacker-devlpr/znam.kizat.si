import { useEffect, useId, useReducer, useRef } from 'react';
import { ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import { initialQuizState, isResolved, optionLetter, quizScore, reduceQuiz } from '../lib/quiz.js';

const identity = (text) => text;

function optionStatus(state, quiz, index, option) {
  const item = quiz.questions[index];
  const pick = state.picks[index];
  const resolved = isResolved(state, quiz, index);
  if (resolved && option === item.correct) return 'correct';
  if (option === pick || state.tried[index].includes(option)) return 'wrong';
  return resolved || pick !== null ? 'muted' : 'idle';
}

function QuestionView({ quiz, state, dispatch, renderText, focusRef }) {
  const index = state.current;
  const item = quiz.questions[index];
  const pick = state.picks[index];
  const resolved = isResolved(state, quiz, index);
  const wrong = pick !== null && !resolved;
  const questionId = useId();
  const last = index + 1 >= quiz.questions.length;

  return (
    <>
      <div id={questionId} className="tutor-quiz__question" tabIndex={-1} ref={focusRef}>
        {renderText(item.question)}
      </div>
      <ul className="tutor-quiz__options" aria-labelledby={questionId}>
        {item.options.map((text, option) => {
          const status = optionStatus(state, quiz, index, option);
          const locked = pick !== null || resolved || status === 'wrong';
          return (
            <li key={option}>
              <button
                type="button"
                className={`tutor-quiz__option tutor-quiz__option--${status}`}
                data-sound="select"
                aria-disabled={locked}
                onClick={() => !locked && dispatch({ type: 'select', question: index, option })}
              >
                <span className="tutor-quiz__letter" aria-hidden="true">{optionLetter(option)}</span>
                <span className="tutor-quiz__text">{renderText(text)}</span>
                {status === 'correct' && (
                  <span className="tutor-quiz__mark">
                    <Check size={18} strokeWidth={2.25} aria-hidden="true" />
                    <span className="tutor-quiz__sr">Pravilen odgovor</span>
                  </span>
                )}
                {status === 'wrong' && (
                  <span className="tutor-quiz__mark">
                    <X size={18} strokeWidth={2.25} aria-hidden="true" />
                    <span className="tutor-quiz__sr">Napačen odgovor</span>
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="tutor-quiz__feedback" role="status" aria-live="polite">
        {pick !== null && (
          <div className={`tutor-quiz__verdict tutor-quiz__verdict--${pick === item.correct ? 'ok' : 'bad'}`}>
            <strong>
              {pick === item.correct ? 'Pravilno!' : resolved ? 'Pravilni odgovor je razkrit.' : 'Napačno.'}
            </strong>
            {wrong && <span> Poskusi znova ali si oglej pravilni odgovor.</span>}
            {resolved && item.explanation && (
              <div className="tutor-quiz__explanation">{renderText(item.explanation)}</div>
            )}
          </div>
        )}
      </div>
      <div className="tutor-quiz__actions">
        {wrong && (
          <>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => dispatch({ type: 'retry', question: index })}
            >
              <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
              Poskusi znova
            </button>
            <button
              type="button"
              className="btn btn--tertiary btn--sm"
              onClick={() => dispatch({ type: 'reveal', question: index })}
            >
              Pokaži odgovor
            </button>
          </>
        )}
        {resolved && (
          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => dispatch({ type: 'next' })}
          >
            {last ? 'Prikaži rezultat' : 'Naprej'}
            <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}

function ResultView({ quiz, state, dispatch, renderText, focusRef }) {
  const total = quiz.questions.length;
  const score = quizScore(state, quiz);
  const message = score === total
    ? 'Odlično, vse pravilno ob prvem poskusu!'
    : score >= total / 2
      ? 'Dobro opravljeno! Pri nekaterih vprašanjih si lahko še popraviš rezultat.'
      : 'Še malo vaje in šlo bo bolje. Poskusi znova!';

  return (
    <>
      <div className="tutor-quiz__result" tabIndex={-1} ref={focusRef}>
        <p className="tutor-quiz__score">{score} od {total}</p>
        <p className="tutor-quiz__message">{message}</p>
      </div>
      <ol className="tutor-quiz__review">
        {quiz.questions.map((item, index) => {
          const ok = state.firstPicks[index] === item.correct;
          return (
            <li key={index} className={`tutor-quiz__review-item tutor-quiz__review-item--${ok ? 'ok' : 'bad'}`}>
              <span className="tutor-quiz__mark">
                {ok ? <Check size={16} strokeWidth={2.25} aria-hidden="true" /> : <X size={16} strokeWidth={2.25} aria-hidden="true" />}
                <span className="tutor-quiz__sr">{ok ? 'Pravilno ob prvem poskusu:' : 'Napačno ob prvem poskusu:'}</span>
              </span>
              <span>{renderText(item.question)}</span>
            </li>
          );
        })}
      </ol>
      <div className="tutor-quiz__actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={() => dispatch({ type: 'restart' })}
        >
          <RotateCcw size={16} strokeWidth={2} aria-hidden="true" />
          Ponovi kviz
        </button>
      </div>
    </>
  );
}

// Prikaz kviza glede na stanje; ločen od useReducer, da ga je mogoče preizkusiti.
export function QuizView({ quiz, state, dispatch, renderText = identity, focusRef }) {
  const total = quiz.questions.length;
  const step = state.finished ? total : state.current;
  const View = state.finished ? ResultView : QuestionView;
  return (
    <section className="tutor-quiz" aria-label={quiz.title}>
      <header className="tutor-quiz__head">
        <span className="tutor-quiz__title">{quiz.title}</span>
        <span className="tutor-quiz__progress">
          {state.finished ? 'Rezultat' : `Vprašanje ${state.current + 1} od ${total}`}
        </span>
      </header>
      <div className="tutor-quiz__bar" aria-hidden="true">
        <span style={{ width: `${(step / total) * 100}%` }} />
      </div>
      <View quiz={quiz} state={state} dispatch={dispatch} renderText={renderText} focusRef={focusRef} />
      {quiz.skipped > 0 && (
        <p className="tutor-quiz__note">Nekaterih vprašanj ni bilo mogoče prikazati.</p>
      )}
    </section>
  );
}

// Kviz deluje v celoti v brskalniku: odgovarjanje ne pokliče strežnika, zato ne
// porabi kreditov.
export function Quiz({ quiz, renderText }) {
  const [state, dispatch] = useReducer(
    (current, action) => reduceQuiz(current, action, quiz),
    quiz,
    initialQuizState
  );
  const focusRef = useRef(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    focusRef.current?.focus();
  }, [state.current, state.finished]);

  return <QuizView quiz={quiz} state={state} dispatch={dispatch} renderText={renderText} focusRef={focusRef} />;
}
