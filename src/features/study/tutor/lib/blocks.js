import { normalizeFlowchart } from './flowchart.js';
import { normalizeGraph } from './graph.js';
import { normalizeQuiz } from './quiz.js';

// Strukturirani bloki v odgovoru tutorja: model jih zapiše kot ograjeni blok
// (```graph, ```quiz, ```flowchart) z JSON-om, odjemalec pa podatke preveri,
// preden jih izriše.
export const BLOCKS = {
  graph: { normalize: normalizeGraph, noun: 'graf', pending: 'Pripravljam graf …' },
  quiz: { normalize: normalizeQuiz, noun: 'kviz', pending: 'Pripravljam kviz …' },
  flowchart: { normalize: normalizeFlowchart, noun: 'diagram poteka', pending: 'Pripravljam diagram poteka …' },
};

export const BLOCK_CLASS_PATTERN = /^language-(graph|quiz|flowchart)$/;

// Vrne { ok: true, data } ali { ok: false }; nikoli ne vrže napake, ker
// začasni (še ne dokončani) JSON med pretakanjem ni redek.
export function parseBlock(language, source) {
  const block = BLOCKS[language];
  if (!block) return { ok: false };
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    return { ok: false };
  }
  try {
    const data = block.normalize(parsed);
    return data ? { ok: true, data } : { ok: false };
  } catch {
    return { ok: false };
  }
}
