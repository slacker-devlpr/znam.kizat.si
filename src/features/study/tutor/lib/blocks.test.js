import assert from 'node:assert/strict';
import test from 'node:test';
import { parseBlock } from './blocks.js';
import { layoutFlowchart, normalizeFlowchart, wrapLabel } from './flowchart.js';
import {
  describePoint,
  formatNumber,
  layoutGraph,
  listDataPoints,
  nearestPoint,
  normalizeGraph,
  scalesFor,
  ticksFor,
} from './graph.js';
import { initialQuizState, isResolved, normalizeQuiz, quizScore, reduceQuiz } from './quiz.js';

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
    { id: 'odd', label: 'Liho' },
    { id: 'end', label: 'Konec', type: 'end' },
  ],
  edges: [
    { from: 'start', to: 'check' },
    { from: 'check', to: 'even', label: 'da' },
    { from: 'check', to: 'odd', label: 'ne' },
    { from: 'even', to: 'end' },
    { from: 'odd', to: 'end' },
  ],
};

test('quiz validation accepts well-formed multiple-choice questions', () => {
  const quiz = normalizeQuiz(quizSource);
  assert.equal(quiz.title, 'Ulomki');
  assert.equal(quiz.questions.length, 2);
  assert.equal(quiz.questions[1].explanation, '');
  assert.equal(quiz.skipped, 0);
});

test('quiz validation rejects unusable data and drops only invalid questions', () => {
  assert.equal(normalizeQuiz(null), null);
  assert.equal(normalizeQuiz({ questions: [] }), null);
  assert.equal(normalizeQuiz({ questions: [{ question: 'Q', options: ['a', 'b'], correct: 2 }] }), null);
  const mixed = normalizeQuiz({
    questions: [
      quizSource.questions[0],
      { question: 'Ena možnost', options: ['a'], correct: 0 },
      { question: 'Podvojeno', options: ['a', 'A'], correct: 0 },
      { question: 'Neceloštevilski indeks', options: ['a', 'b'], correct: 0.5 },
    ],
  });
  assert.equal(mixed.questions.length, 1);
  assert.equal(mixed.skipped, 3);
});

test('quiz restores LaTeX commands that JSON turned into control characters', () => {
  const quiz = normalizeQuiz({
    questions: [{ question: JSON.parse('"Izraz $\\frac{1}{2}$"'), options: ['a', 'b'], correct: 0 }],
  });
  assert.equal(quiz.questions[0].question, 'Izraz $\\frac{1}{2}$');
});

test('quiz answering gives feedback, allows retry and scores first attempts without a server', () => {
  const quiz = normalizeQuiz(quizSource);
  let state = initialQuizState(quiz);
  assert.equal(reduceQuiz(state, { type: 'next' }, quiz), state, 'cannot skip an unanswered question');

  state = reduceQuiz(state, { type: 'select', question: 0, option: 1 }, quiz);
  assert.equal(state.picks[0], 1);
  assert.equal(isResolved(state, quiz, 0), false);
  assert.equal(reduceQuiz(state, { type: 'select', question: 0, option: 0 }, quiz), state, 'answer is locked');
  assert.equal(reduceQuiz(state, { type: 'next' }, quiz), state, 'wrong answer must be retried or revealed');

  state = reduceQuiz(state, { type: 'retry', question: 0 }, quiz);
  assert.equal(state.picks[0], null);
  assert.deepEqual(state.tried[0], [1]);
  assert.equal(reduceQuiz(state, { type: 'select', question: 0, option: 1 }, quiz), state, 'tried option stays blocked');
  state = reduceQuiz(state, { type: 'select', question: 0, option: 0 }, quiz);
  assert.equal(isResolved(state, quiz, 0), true);
  state = reduceQuiz(state, { type: 'next' }, quiz);

  state = reduceQuiz(state, { type: 'select', question: 1, option: 0 }, quiz);
  state = reduceQuiz(state, { type: 'reveal', question: 1 }, quiz);
  assert.equal(isResolved(state, quiz, 1), true);
  state = reduceQuiz(state, { type: 'next' }, quiz);
  assert.equal(state.finished, true);
  assert.equal(quizScore(state, quiz), 0, 'retried and revealed answers do not count as correct first time');

  const restarted = reduceQuiz(state, { type: 'restart' }, quiz);
  assert.deepEqual(restarted, initialQuizState(quiz));
});

test('flowchart validation checks ids, references and node types', () => {
  const chart = normalizeFlowchart(flowSource);
  assert.equal(chart.nodes[2].type, 'process');
  assert.equal(chart.edges.length, 5);

  const bad = (patch) => normalizeFlowchart({ ...flowSource, ...patch });
  assert.equal(bad({ nodes: [flowSource.nodes[0]] }), null);
  assert.equal(bad({ nodes: [...flowSource.nodes, { id: 'end', label: 'Podvojen' }] }), null);
  assert.equal(bad({ nodes: [{ id: 'a b', label: 'x' }, flowSource.nodes[1]] }), null);
  assert.equal(bad({ nodes: [{ id: 'start', label: 'x', type: 'circle' }, flowSource.nodes[1]] }), null);
  assert.equal(bad({ edges: [{ from: 'start', to: 'missing' }] }), null);
  assert.equal(bad({ edges: [{ from: 'start', to: 'start' }] }), null);
  assert.equal(bad({ edges: [] }), null);
  const deduped = bad({ edges: [flowSource.edges[0], flowSource.edges[0]] });
  assert.equal(deduped.edges.length, 1);
});

test('flowchart layout keeps nodes apart, within bounds, and edges attached', () => {
  const looping = normalizeFlowchart({
    nodes: [
      { id: 'a', label: 'Začetek', type: 'start' },
      { id: 'b', label: 'Preberi vnos' },
      { id: 'c', label: 'Je vnos veljaven?', type: 'decision' },
      { id: 'd', label: 'Izpiši rezultat' },
      { id: 'e', label: 'Konec', type: 'end' },
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'b', label: 'ne' },
      { from: 'c', to: 'd', label: 'da' },
      { from: 'a', to: 'd' },
      { from: 'd', to: 'e' },
    ],
  });
  for (const chart of [normalizeFlowchart(flowSource), looping]) {
    for (const width of [300, 420, 700]) {
      const layout = layoutFlowchart(chart, width);
      assert.equal(layout.edges.length, chart.edges.length);
      for (const node of layout.nodes) {
        assert.ok(node.x >= 0 && node.x + node.w <= layout.width, `${node.id} horizontally inside at ${width}`);
        assert.ok(node.y >= 0 && node.y + node.h <= layout.height, `${node.id} vertically inside at ${width}`);
      }
      layout.nodes.forEach((a, i) => layout.nodes.slice(i + 1).forEach((b) => {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `${a.id} and ${b.id} do not overlap at ${width}`);
      }));
      for (const edge of layout.edges) assert.doesNotMatch(edge.path, /NaN|undefined/);
      const perLayer = new Map();
      layout.nodes.forEach((node) => perLayer.set(node.layer, (perLayer.get(node.layer) || 0) + 1));
      assert.ok(Math.max(...perLayer.values()) <= layout.columns);
    }
  }
  assert.ok(layoutFlowchart(normalizeFlowchart(flowSource), 300).width <= 300 + 40, 'narrow layouts stay compact');
});

test('flowchart labels wrap without losing words or exceeding limits', () => {
  assert.deepEqual(wrapLabel('Preberi vnos uporabnika', 12), ['Preberi vnos', 'uporabnika']);
  const long = wrapLabel('Dolgo besedilo '.repeat(10).trim(), 12, 3);
  assert.equal(long.length, 3);
  assert.ok(long.every((line) => line.length <= 12));
  assert.ok(long[2].endsWith('…'));
  assert.ok(wrapLabel('Nenavadnodolgabeseda', 8).every((line) => line.length <= 8));
});

test('graph validation keeps existing line, scatter and bar behaviour', () => {
  const line = normalizeGraph({ series: [{ points: [[0, 0], [1, 1]] }] });
  assert.equal(line.series[0].type, 'line');
  assert.equal(line.title, 'Graf');
  assert.equal(normalizeGraph({ series: [{ points: [[0, 0]] }] }), null);
  assert.equal(normalizeGraph({ series: [{ type: 'pie', points: [[0, 0], [1, 1]] }] }), null);
  assert.equal(normalizeGraph({ series: [{ type: 'bar', points: [['a', 1]] }, { points: [[0, 0], [1, 1]] }] }), null);
  assert.equal(normalizeGraph({ xRange: [2, 1], series: [{ points: [[0, 0], [1, 1]] }] }), null);
  assert.equal(normalizeGraph({ series: [{ type: 'scatter', points: [[null, null]] }] }), null);
  const gap = normalizeGraph({ series: [{ points: [[0, 0], [1, 1], [null, null], [2, 2], [3, 3]] }] });
  assert.equal(gap.series[0].points[2], null);
  const bars = normalizeGraph({ series: [{ name: 'A', type: 'bar', points: [['x', 3], ['y', -1]] }] });
  assert.deepEqual(bars.categories, ['x', 'y']);
  assert.ok(bars.minY <= -1 && bars.maxY >= 3);
});

test('graph layout adapts to width and keeps tick labels countable', () => {
  const graph = normalizeGraph({
    series: [{ type: 'bar', points: ['Pomlad', 'Poletje', 'Jesen', 'Zima', 'Pomladanski', 'Dolgakategorija'].map((name, i) => [name, i + 1]) }],
  });
  const narrow = layoutGraph(graph, 280);
  const wide = layoutGraph(graph, 800);
  assert.equal(narrow.width, 280);
  assert.equal(wide.width, 800);
  assert.equal(narrow.categoryLabels.rotate, true);
  assert.equal(wide.categoryLabels.rotate, false);
  assert.ok(narrow.plotWidth > 0 && narrow.plotHeight > 0);
  assert.ok(layoutGraph(graph, 0).width > 0, 'unknown width falls back to a default');
  assert.ok(ticksFor(0, 100, 3).length <= 6);
});

test('equal-scale graphs preserve distances and explicit ranges at different widths', () => {
  for (const [xRange, yRange] of [[[-4, 6], [-2, 2]], [[-2, 2], [-10, 10]]]) {
    const graph = normalizeGraph({
      xRange,
      yRange,
      series: [{ points: [[0, 0], [1, 0], [0, 1]] }],
    });
    for (const width of [280, 400, 800]) {
      const layout = layoutGraph(graph, width, true);
      const { x, y } = scalesFor(graph, layout);
      assert.ok(Math.abs((x(1) - x(0)) - (y(0) - y(1))) < 1e-10);
      assert.ok(layout.plotWidth > 0 && layout.plotHeight > 0);
      assert.deepEqual([graph.minX, graph.maxX, graph.minY, graph.maxY], [...xRange, ...yRange]);
      const normal = layoutGraph(graph, width, false);
      assert.notEqual(normal.plotWidth / (xRange[1] - xRange[0]), normal.plotHeight / (yRange[1] - yRange[0]));
    }
  }
});

test('graph data points can be listed, described and found by position', () => {
  const graph = normalizeGraph({
    xLabel: 'čas',
    yLabel: 'pot',
    series: [
      { name: 'A', points: [[0, 0], [null, null], [2, 4]] },
      { name: 'B', type: 'line', points: [[1, 1], [3, 9]] },
    ],
  });
  const points = listDataPoints(graph);
  assert.deepEqual(points.map((point) => `${point.series}${point.x}`), ['A0', 'B1', 'A2', 'B3']);
  assert.equal(nearestPoint(points.map((point) => ({ x: point.x * 10, y: point.y })), 21, 4), 2);
  assert.equal(nearestPoint([], 0, 0), -1);
  assert.match(describePoint(graph, points[2]), /^A: čas = 2, pot = 4$/);
  assert.equal(formatNumber(0.5), '0,5');
  assert.equal(formatNumber(1e21), '1e+21');
});

test('parseBlock tolerates partial streaming output and invalid generated data', () => {
  assert.deepEqual(parseBlock('quiz', '{"title":"Kviz","questions":[{"question":'), { ok: false });
  assert.deepEqual(parseBlock('graph', 'not json'), { ok: false });
  assert.deepEqual(parseBlock('flowchart', '{"nodes":[],"edges":[]}'), { ok: false });
  assert.deepEqual(parseBlock('quiz', 'null'), { ok: false });
  assert.deepEqual(parseBlock('table', '{}'), { ok: false });
  assert.equal(parseBlock('quiz', JSON.stringify(quizSource)).ok, true);
  assert.equal(parseBlock('flowchart', JSON.stringify(flowSource)).ok, true);
  assert.equal(parseBlock('graph', '{"series":[{"points":[[0,0],[1,1]]}]}').ok, true);
});
