import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { initialQuizState, reduceQuiz } from '../lib/quiz.js';

const fence = (language, value) => `\`\`\`${language}\n${typeof value === 'string' ? value : JSON.stringify(value)}\n\`\`\``;

const quizSource = {
  title: 'Ulomki',
  questions: [
    { question: 'Koliko je 1/2 + 1/2?', options: ['1', '2', '1/4'], correct: 0, explanation: 'Polovica in polovica sta celota.' },
    { question: 'Koliko je 2 · 3?', options: ['5', '6'], correct: 1 },
  ],
};
const flowSource = {
  title: 'Sodo ali liho',
  nodes: [
    { id: 'start', label: 'Začetek', type: 'start' },
    { id: 'check', label: 'Je število deljivo z 2?', type: 'decision' },
    { id: 'even', label: 'Sodo' },
    { id: 'end', label: 'Konec', type: 'end' },
  ],
  edges: [
    { from: 'start', to: 'check' },
    { from: 'check', to: 'even', label: 'da' },
    { from: 'check', to: 'end', label: 'ne' },
    { from: 'even', to: 'end' },
  ],
};
const graphSource = {
  title: 'Prodaja',
  xLabel: 'Čas',
  yLabel: 'Evri',
  series: [
    { name: 'A', points: [[0, 1], [1, 3], [2, 2]] },
    { name: 'B', points: [[0, 2], [1, 1], [2, 4]] },
  ],
};

test('structured blocks render with validation, streaming placeholders and fallbacks', async () => {
  const server = await createServer({
    configFile: false,
    plugins: [react()],
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'error',
  });
  try {
    const { Markdown } = await server.ssrLoadModule('/src/features/study/tutor/components/Markdown.jsx');
    const { QuizView } = await server.ssrLoadModule('/src/features/study/tutor/components/Quiz.jsx');
    const { normalizeQuiz } = await server.ssrLoadModule('/src/features/study/tutor/lib/quiz.js');
    const render = (text, props = {}) => renderToStaticMarkup(createElement(Markdown, props, text));

    const quiz = render(`Uvod\n\n${fence('quiz', quizSource)}`);
    assert.match(quiz, /class="tutor-quiz"/);
    assert.match(quiz, /Vprašanje 1 od 2/);
    assert.equal(quiz.match(/tutor-quiz__option /g).length, 3);
    assert.doesNotMatch(quiz, /Polovica in polovica/, 'explanation stays hidden until the question is answered');

    const flow = render(fence('flowchart', flowSource));
    assert.match(flow, /<svg[^>]*role="img"/);
    assert.match(flow, /Besedilni opis diagrama/);
    assert.match(flow, /da → Sodo/);
    assert.equal(flow.match(/tutor-flow__node /g).length, 4);
    assert.match(flow, /tutor-flow__edge-label/);

    const graph = render(fence('graph', graphSource));
    assert.match(graph, /tutor-graph__legend/);
    assert.match(graph, /aria-pressed="true"/);
    assert.match(graph, /Besedilni opis in podatki/);
    assert.match(graph, /<th scope="col">Evri<\/th>/);
    assert.match(graph, /role="status"/);
    assert.match(graph, /aria-pressed="false"[^>]*>Enako merilo osi/);
    assert.match(graph, /Dotaknite se grafa za podatke/);
    assert.match(graph, /Premaknite miško po grafu za podatke/);

    const geometry = render(fence('graph', { ...graphSource, equalScale: true }));
    assert.match(geometry, /aria-pressed="false"[^>]*>Enako merilo osi/);

    const bars = render(fence('graph', { series: [{ name: 'S', type: 'bar', points: [['Pomlad', 12], ['Poletje', 20]] }] }));
    assert.match(bars, /tutor-graph__value/);
    assert.doesNotMatch(bars, /Enako merilo osi/);
    assert.doesNotMatch(bars, /tutor-graph__legend/, 'single series needs no legend');

    const partial = '{"title":"Kviz","questions":[{"question":"Pol';
    const streaming = render(fence('quiz', partial).replace(/\n```$/, ''), { streaming: true });
    assert.match(streaming, /Pripravljam kviz/);
    assert.doesNotMatch(streaming, /Pol/);

    const invalid = render(fence('flowchart', { nodes: [], edges: [] }));
    assert.match(invalid, /tutor-block--invalid/);
    assert.match(invalid, /Pokaži izvorne podatke/);
    const stopped = render(fence('graph', partial));
    assert.match(stopped, /tutor-block--invalid/, 'a finished message never shows a permanent loading state');

    const plain = render('```js\nconst a = 1;\n```');
    assert.match(plain, /<pre><code class="language-js">/);

    const { TutorConversation } = await server.ssrLoadModule('/src/features/study/tutor/components/TutorConversation.jsx');
    const conversation = renderToStaticMarkup(createElement(TutorConversation, {
      chat: {
        id: 'chat',
        title: 'Pogovor',
        messages: [{ id: 'answer', role: 'assistant', text: 'Razlaga.', suggestions: ['Primer?', 'Zakaj?'], citations: [{ url: 'https://example.org/', title: 'Vir' }] }],
      },
      sending: false,
    }));
    assert.match(conversation, /msg__sources-toggle/);
    assert.match(conversation, /msg__suggestion/);
    assert.match(conversation, /Primer\?/);

    const uncitedOnly = renderToStaticMarkup(createElement(TutorConversation, {
      chat: {
        id: 'chat',
        title: 'Pogovor',
        messages: [{ id: 'answer', role: 'assistant', text: 'Razlaga.', citations: [{ url: 'https://example.org/', title: 'Vir', cited: false }] }],
      },
      sending: false,
    }));
    assert.doesNotMatch(uncitedOnly, /msg__sources-toggle/);

    for (const search of [
      { searched: true },
      { serverToolCalls: [{ calls: [{ status: 'completed' }] }] },
      { searched: true, citations: [{ url: 'https://example.org/', title: 'Vir', cited: false }] },
    ]) {
      const emptySearch = renderToStaticMarkup(createElement(TutorConversation, {
        chat: {
          id: 'chat',
          title: 'Pogovor',
          messages: [{ id: 'answer', role: 'assistant', text: 'Razlaga.', ...search }],
        },
        sending: false,
      }));
      assert.doesNotMatch(emptySearch, /msg__sources-toggle/);
      assert.match(emptySearch, /Kopiraj odgovor/);
    }

    const { CardTutorSheet } = await server.ssrLoadModule('/src/features/study/practice/components/CardTutorSheet.jsx');
    const cardConversation = renderToStaticMarkup(createElement(CardTutorSheet, {
      card: { front: 'A', back: 'B' },
      tokens: 10,
      sending: true,
      messages: [{ id: 'answer', role: 'assistant', text: '' }],
    }));
    assert.match(cardConversation, /aria-label="Tutor piše"/);

    const taggedQuiz = render(
      `<quiz>${JSON.stringify(quizSource)}</quiz>`
    );
    assert.match(taggedQuiz, /class="tutor-quiz"/);
    assert.doesNotMatch(taggedQuiz, /<quiz>|questions|correct/);

    const partialTaggedQuiz = render(
      '<quiz>{"title":"Kviz","questions":[{"question":"Del',
      { streaming: true }
    );
    assert.match(partialTaggedQuiz, /Pripravljam kviz/);
    assert.doesNotMatch(partialTaggedQuiz, /&lt;quiz&gt;|questions/);

    const brokenMath = [
      'Pomembno je:',
      '',
      '- 1 dag=10 g=0,01 kg=10−2 kg1 dag=10 g=0,01 kg=10−2 kg',
      '- 1 km3=(103 m)3=109 m31 km3=(103 m)3=109 m3',
      '',
      'Zato velja:',
      '',
      '=6{,}1\\\\cdot \\\\frac{10^{-2}}{10^9}\\\\ \\\\frac{\\\\mathrm{kg}}{\\\\mathrm{m}^3} =6{,}1\\\\cdot 10^{-11}\\\\ \\\\frac{\\\\mathrm{kg}}{\\\\mathrm{m}^3}$$ Torej je pravilen rezultat: $$6{,}1\\\\cdot 10^{-11}\\\\ \\\\frac{\\\\mathrm{kg}}{\\\\mathrm{m}^3}$$ Če je na koncu res $10^{-11}$, je odlično.',
    ].join('\n');
    const repairedMath = render(brokenMath);
    assert.doesNotMatch(repairedMath, /katex-error/);
    assert.doesNotMatch(repairedMath, /\$\$/);
    assert.doesNotMatch(repairedMath, /kg1 dag|m31 km3/);
    assert.match(repairedMath, /class="katex"/);

    const invalidMath = render(
      '$$=6{,}1\\\\cdot\\\\frac{10^{-2}\\\\,\\\\mathrm{kg}}{10^9\\\\,\\\\mathrm{m}^3}}$$\n\nŠe naprej pravilno besedilo.'
    );
    assert.doesNotMatch(invalidMath, /katex-error/);
    assert.doesNotMatch(invalidMath, /style="color:#cc0000"/);
    assert.match(invalidMath, /6,1 ·/);
    assert.match(invalidMath, /10\^-2 kg/);
    assert.match(invalidMath, /Še naprej pravilno besedilo/);

    const data = normalizeQuiz(quizSource);
    const view = (state) => renderToStaticMarkup(createElement(QuizView, { quiz: data, state, dispatch: () => {} }));
    let state = initialQuizState(data);
    state = reduceQuiz(state, { type: 'select', question: 0, option: 1 }, data);
    let html = view(state);
    assert.match(html, /Napačno\./);
    assert.match(html, /Poskusi znova/);
    assert.match(html, /Pokaži odgovor/);
    assert.match(html, /tutor-quiz__option--wrong/);
    assert.doesNotMatch(html, /Polovica in polovica/);

    state = reduceQuiz(state, { type: 'retry', question: 0 }, data);
    state = reduceQuiz(state, { type: 'select', question: 0, option: 0 }, data);
    html = view(state);
    assert.match(html, /Pravilno!/);
    assert.match(html, /Polovica in polovica sta celota/);
    assert.match(html, /tutor-quiz__option--correct/);
    assert.match(html, /Naprej/);

    state = reduceQuiz(state, { type: 'next' }, data);
    state = reduceQuiz(state, { type: 'select', question: 1, option: 1 }, data);
    html = view(state);
    assert.match(html, /Prikaži rezultat/);
    state = reduceQuiz(state, { type: 'next' }, data);
    html = view(state);
    assert.match(html, /1 od 2/);
    assert.match(html, /Ponovi kviz/);
  } finally {
    await server.close();
  }
});
