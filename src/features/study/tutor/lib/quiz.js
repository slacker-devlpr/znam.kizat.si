import { restoreLatex } from '../../../../../shared/latexRestore.js';

export const MAX_QUESTIONS = 10;
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
const MAX_TITLE = 80;
const MAX_QUESTION = 400;
const MAX_OPTION = 200;
const MAX_EXPLANATION = 800;

function cleanText(value, limit) {
  if (typeof value !== 'string') return null;
  const text = restoreLatex(value).trim();
  return text && text.length <= limit ? text : null;
}

function normalizeQuestion(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.options)) return null;
  const question = cleanText(raw.question, MAX_QUESTION);
  if (!question) return null;
  if (raw.options.length < MIN_OPTIONS || raw.options.length > MAX_OPTIONS) return null;
  const options = raw.options.map((option) => cleanText(option, MAX_OPTION));
  if (options.some((option) => option === null)) return null;
  if (new Set(options.map((option) => option.toLowerCase())).size !== options.length) return null;
  if (!Number.isInteger(raw.correct) || raw.correct < 0 || raw.correct >= options.length) return null;
  const explanation = raw.explanation == null ? '' : cleanText(raw.explanation, MAX_EXPLANATION);
  if (explanation === null) return null;
  return { question, options, correct: raw.correct, explanation };
}

// Vrne očiščen kviz ali null. Neveljavna vprašanja se izpustijo, če ostane vsaj
// eno veljavno; število izpuščenih se vrne v `skipped`.
export function normalizeQuiz(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.questions)) return null;
  if (raw.questions.length === 0 || raw.questions.length > MAX_QUESTIONS) return null;
  const questions = raw.questions.map(normalizeQuestion).filter(Boolean);
  if (questions.length === 0) return null;
  return {
    title: cleanText(raw.title, MAX_TITLE) || 'Kviz',
    questions,
    skipped: raw.questions.length - questions.length,
  };
}

export function initialQuizState(quiz) {
  return {
    current: 0,
    finished: false,
    picks: quiz.questions.map(() => null),
    firstPicks: quiz.questions.map(() => null),
    tried: quiz.questions.map(() => []),
    revealed: quiz.questions.map(() => false),
  };
}

function replaceAt(list, index, value) {
  const copy = [...list];
  copy[index] = value;
  return copy;
}

// Vprašanje je rešeno, ko je izbran pravilni odgovor ali ko je odgovor razkrit.
export function isResolved(state, quiz, question) {
  return state.picks[question] === quiz.questions[question].correct || state.revealed[question];
}

// Čista funkcija stanja kviza: vse poteka v brskalniku, zato odgovarjanje ne
// porabi nobenega kredita.
export function reduceQuiz(state, action, quiz) {
  const { questions } = quiz;
  const item = questions[action.question ?? state.current];
  switch (action.type) {
    case 'select': {
      const { question, option } = action;
      if (!item || state.picks[question] !== null || state.revealed[question]) return state;
      if (!Number.isInteger(option) || option < 0 || option >= item.options.length) return state;
      if (state.tried[question].includes(option)) return state;
      return {
        ...state,
        picks: replaceAt(state.picks, question, option),
        firstPicks: state.firstPicks[question] === null
          ? replaceAt(state.firstPicks, question, option)
          : state.firstPicks,
        tried: option === item.correct
          ? state.tried
          : replaceAt(state.tried, question, [...state.tried[question], option]),
      };
    }
    case 'retry': {
      const { question } = action;
      if (!item || state.picks[question] === null || isResolved(state, quiz, question)) return state;
      return { ...state, picks: replaceAt(state.picks, question, null) };
    }
    case 'reveal': {
      const { question } = action;
      if (!item || state.picks[question] === null || isResolved(state, quiz, question)) return state;
      return { ...state, revealed: replaceAt(state.revealed, question, true) };
    }
    case 'next': {
      if (state.finished || !isResolved(state, quiz, state.current)) return state;
      return state.current + 1 >= questions.length
        ? { ...state, finished: true }
        : { ...state, current: state.current + 1 };
    }
    case 'restart':
      return initialQuizState(quiz);
    default:
      return state;
  }
}


// Točke štejejo le pravilne odgovore ob prvem poskusu.
export function quizScore(state, quiz) {
  return quiz.questions.filter((item, index) => state.firstPicks[index] === item.correct).length;
}

export function optionLetter(index) {
  return String.fromCharCode(65 + index);
}
