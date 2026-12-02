export const MAX_NODES = 20;
export const MAX_EDGES = 40;
const NODE_TYPES = ['start', 'end', 'process', 'decision'];
const NODE_TYPE_NAMES = { start: 'začetek', end: 'konec', process: 'korak', decision: 'odločitev' };
const ID_PATTERN = /^[A-Za-z0-9_-]{1,30}$/;
const MAX_LABEL = 60;
const MAX_EDGE_LABEL = 24;
const MAX_TITLE = 80;

const NODE_WIDTH = 156;
const DECISION_WIDTH = 188;
const LINE_HEIGHT = 17;
const GAP_X = 28;
const GAP_Y = 52;
const PADDING = 16;
const LANE_WIDTH = 14;
const PAD_Y = 30;

function cleanText(value, limit) {
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/\s+/g, ' ');
  return text ? text.slice(0, limit) : null;
}

// Vrne očiščen diagram ali null, če model ni ustvaril veljavnih podatkov.
export function normalizeFlowchart(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null;
  if (raw.nodes.length < 2 || raw.nodes.length > MAX_NODES) return null;
  if (raw.edges.length === 0 || raw.edges.length > MAX_EDGES) return null;

  const ids = new Set();
  const nodes = [];
  for (const item of raw.nodes) {
    if (!item || typeof item !== 'object') return null;
    if (typeof item.id !== 'string' || !ID_PATTERN.test(item.id) || ids.has(item.id)) return null;
    const label = cleanText(item.label, MAX_LABEL);
    if (!label) return null;
    if (item.type != null && !NODE_TYPES.includes(item.type)) return null;
    ids.add(item.id);
    nodes.push({ id: item.id, label, type: item.type || 'process' });
  }

  const edges = [];
  const seen = new Set();
  for (const item of raw.edges) {
    if (!item || typeof item !== 'object') return null;
    if (!ids.has(item.from) || !ids.has(item.to) || item.from === item.to) return null;
    if (item.label != null && typeof item.label !== 'string') return null;
    const key = `${item.from}\u0000${item.to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ from: item.from, to: item.to, label: cleanText(item.label, MAX_EDGE_LABEL) || '' });
  }

  return {
    title: cleanText(raw.title, MAX_TITLE) || 'Diagram poteka',
    nodes,
    edges,
  };
}

// Razdeli besedilo v vrstice; preveč dolgo besedilo se skrajša z »…«.
export function wrapLabel(text, maxChars, maxLines = 3) {
  const words = text.split(' ').flatMap((word) => {
    const parts = [];
    for (let i = 0; i < word.length; i += maxChars) parts.push(word.slice(i, i + maxChars));
    return parts;
  });
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= maxChars) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  kept[maxLines - 1] = `${last.length >= maxChars ? last.slice(0, maxChars - 1) : last}…`;
  return kept;
}

// Število vozlišč v eni plasti se prilagodi širini, da je besedilo berljivo.
export function columnsForWidth(width) {
  if (width >= 560) return 3;
  if (width >= 360) return 2;
  return 1;
}

function assignLayers(chart, columns) {
  const index = new Map(chart.nodes.map((node, i) => [node.id, i]));
  const outgoing = chart.nodes.map(() => []);
  const incoming = chart.nodes.map(() => 0);
  chart.edges.forEach((edge) => {
    outgoing[index.get(edge.from)].push(index.get(edge.to));
    incoming[index.get(edge.to)] += 1;
  });

  const state = chart.nodes.map(() => 0);
  const postorder = [];
  const back = new Set();
  const visit = (node) => {
    state[node] = 1;
    for (const target of outgoing[node]) {
      if (state[target] === 1) back.add(`${node}>${target}`);
      else if (state[target] === 0) visit(target);
    }
    state[node] = 2;
    postorder.push(node);
  };
  const roots = chart.nodes.map((_, i) => i).sort((a, b) => (incoming[a] > 0) - (incoming[b] > 0) || a - b);
  roots.forEach((node) => {
    if (state[node] === 0) visit(node);
  });

  const forwardIn = chart.nodes.map(() => []);
  chart.edges.forEach((edge) => {
    const from = index.get(edge.from);
    const to = index.get(edge.to);
    if (!back.has(`${from}>${to}`)) forwardIn[to].push(from);
  });

  const layerOf = chart.nodes.map(() => 0);
  const counts = [];
  for (const node of [...postorder].reverse()) {
    let layer = forwardIn[node].reduce((max, from) => Math.max(max, layerOf[from] + 1), 0);
    while ((counts[layer] || 0) >= columns) layer += 1;
    counts[layer] = (counts[layer] || 0) + 1;
    layerOf[node] = layer;
  }
  return { index, layerOf, back, forwardIn };
}

function roundedPath(points, radius = 8) {
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const point = points[i];
    const next = points[i + 1];
    const inLength = Math.hypot(point.x - prev.x, point.y - prev.y);
    const outLength = Math.hypot(next.x - point.x, next.y - point.y);
    const r = Math.min(radius, inLength / 2, outLength / 2);
    if (r < 1) {
      d += ` L${point.x},${point.y}`;
      continue;
    }
    const startX = point.x + ((prev.x - point.x) / inLength) * r;
    const startY = point.y + ((prev.y - point.y) / inLength) * r;
    const endX = point.x + ((next.x - point.x) / outLength) * r;
    const endY = point.y + ((next.y - point.y) / outLength) * r;
    d += ` L${startX},${startY} Q${point.x},${point.y} ${endX},${endY}`;
  }
  const last = points[points.length - 1];
  return `${d} L${last.x},${last.y}`;
}

function spreadPorts(items, node, side) {
  const ordered = [...items].sort((a, b) => a.sortX - b.sortX);
  const span = node.w - (node.type === 'decision' ? 64 : 40);
  const step = ordered.length > 1 ? Math.min(24, span / (ordered.length - 1)) : 0;
  ordered.forEach((item, i) => {
    item.port = { x: node.x + node.w / 2 + (i - (ordered.length - 1) / 2) * step, y: side === 'top' ? node.y : node.y + node.h };
  });
}

// Preprost razpored po plasteh (od zgoraj navzdol): vozlišča se razvrstijo po
// plasteh, povezave čez več plasti in povratne povezave pa tečejo po stranskih
// stezah, da ne prečkajo drugih vozlišč.
export function layoutFlowchart(chart, containerWidth = 640) {
  const columns = columnsForWidth(containerWidth);
  const { index, layerOf, back } = assignLayers(chart, columns);

  const nodes = chart.nodes.map((node, i) => {
    const decision = node.type === 'decision';
    const lines = wrapLabel(node.label, decision ? 20 : 19, 3);
    return {
      ...node,
      lines,
      layer: layerOf[i],
      order: 0,
      w: decision ? DECISION_WIDTH : NODE_WIDTH,
      h: Math.max(decision ? 64 : 44, lines.length * LINE_HEIGHT + (decision ? 30 : 22)),
      x: 0,
      y: 0,
    };
  });

  const layers = [];
  nodes.forEach((node) => {
    (layers[node.layer] ||= []).push(node);
  });
  const placed = layers.map((layer) => layer || []);

  const edgesRaw = chart.edges.map((edge) => ({
    ...edge,
    fromNode: nodes[index.get(edge.from)],
    toNode: nodes[index.get(edge.to)],
  }));
  edgesRaw.forEach((edge) => {
    edge.back = back.has(`${index.get(edge.from)}>${index.get(edge.to)}`);
  });

  const position = new Map();
  const refreshPositions = () => placed.forEach((layer) => layer.forEach((node, i) => position.set(node, i)));
  refreshPositions();
  const barycenter = (node, neighbours) => {
    if (!neighbours.length) return position.get(node);
    return neighbours.reduce((sum, other) => sum + position.get(other), 0) / neighbours.length;
  };
  for (let sweep = 0; sweep < 2; sweep += 1) {
    for (let i = 1; i < placed.length; i += 1) {
      const keys = new Map(placed[i].map((node) => [node, barycenter(node,
        edgesRaw.filter((e) => !e.back && e.toNode === node).map((e) => e.fromNode))]));
      placed[i].sort((a, b) => keys.get(a) - keys.get(b) || position.get(a) - position.get(b));
      refreshPositions();
    }
    for (let i = placed.length - 2; i >= 0; i -= 1) {
      const keys = new Map(placed[i].map((node) => [node, barycenter(node,
        edgesRaw.filter((e) => !e.back && e.fromNode === node).map((e) => e.toNode))]));
      placed[i].sort((a, b) => keys.get(a) - keys.get(b) || position.get(a) - position.get(b));
      refreshPositions();
    }
  }
  placed.forEach((layer) => layer.forEach((node, i) => { node.order = i; }));

  const layerWidths = placed.map((layer) =>
    layer.reduce((sum, node) => sum + node.w, 0) + GAP_X * Math.max(0, layer.length - 1));
  const contentWidth = Math.max(NODE_WIDTH, ...layerWidths);
  const layerHeights = placed.map((layer) => Math.max(0, ...layer.map((node) => node.h)));
  const tops = [];
  let cursor = PAD_Y;
  layerHeights.forEach((height, i) => {
    tops[i] = cursor;
    cursor += height + GAP_Y;
  });
  const height = cursor - GAP_Y + PAD_Y;
  const gapAbove = (layer) => tops[layer] - GAP_Y / 2;
  const gapBelow = (layer) => tops[layer] + layerHeights[layer] + GAP_Y / 2;

  placed.forEach((layer, i) => {
    let x = (contentWidth - layerWidths[i]) / 2;
    layer.forEach((node) => {
      node.x = x;
      node.y = tops[i] + (layerHeights[i] - node.h) / 2;
      x += node.w + GAP_X;
    });
  });

  // Stranske steze za povezave, ki ne gredo v sosednjo plast.
  const laneEdges = edgesRaw.filter((edge) => edge.back || edge.toNode.layer - edge.fromNode.layer > 1);
  laneEdges.forEach((edge) => {
    const middle = (edge.fromNode.x + edge.fromNode.w / 2 + edge.toNode.x + edge.toNode.w / 2) / 2;
    edge.side = middle >= contentWidth / 2 ? 'right' : 'left';
  });
  const leftLanes = laneEdges.filter((edge) => edge.side === 'left').length;
  const rightLanes = laneEdges.length - leftLanes;
  const offsetX = PADDING + leftLanes * LANE_WIDTH;
  const width = offsetX + contentWidth + rightLanes * LANE_WIDTH + PADDING;
  nodes.forEach((node) => { node.x += offsetX; });

  // Vrata na zgornjem/spodnjem robu: naprej vhodne in nazaj izhodne povezave so
  // zgoraj, naprej izhodne in nazaj vhodne pa spodaj.
  const ports = new Map(nodes.map((node) => [node, { top: [], bottom: [] }]));
  edgesRaw.forEach((edge) => {
    const toTop = !edge.back || edge.toNode.layer === edge.fromNode.layer;
    const fromSide = edge.back ? 'top' : 'bottom';
    const laneBias = edge.side === 'right' ? 1e6 : edge.side === 'left' ? -1e6 : 0;
    edge.startPort = { sortX: edge.toNode.x + edge.toNode.w / 2 + laneBias };
    edge.endPort = { sortX: edge.fromNode.x + edge.fromNode.w / 2 + laneBias };
    edge.endSide = toTop ? 'top' : 'bottom';
    ports.get(edge.fromNode)[fromSide].push(edge.startPort);
    ports.get(edge.toNode)[edge.endSide].push(edge.endPort);
    edge.startSide = fromSide;
  });
  nodes.forEach((node) => {
    spreadPorts(ports.get(node).top, node, 'top');
    spreadPorts(ports.get(node).bottom, node, 'bottom');
  });

  let leftIndex = 0;
  let rightIndex = 0;
  const edges = edgesRaw.map((edge, edgeIndex) => {
    const start = edge.startPort.port;
    const end = edge.endPort.port;
    const down = edge.startSide === 'bottom';
    let points;
    let labelAt;

    if (!edge.back && edge.toNode.layer - edge.fromNode.layer === 1) {
      const midY = (start.y + end.y) / 2;
      points = [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end];
      labelAt = { x: start.x, y: start.y + 14 };
    } else {
      const left = edge.side === 'left';
      const laneX = left
        ? offsetX - (leftIndex++) * LANE_WIDTH - LANE_WIDTH
        : offsetX + contentWidth + (rightIndex++) * LANE_WIDTH + LANE_WIDTH;
      const jitter = ((edgeIndex % 3) - 1) * 6;
      const outY = (down ? gapBelow(edge.fromNode.layer) : gapAbove(edge.fromNode.layer)) + jitter;
      const inY = (edge.endSide === 'top' ? gapAbove(edge.toNode.layer) : gapBelow(edge.toNode.layer)) + jitter;
      points = [
        start,
        { x: start.x, y: outY },
        { x: laneX, y: outY },
        { x: laneX, y: inY },
        { x: end.x, y: inY },
        end,
      ];
      labelAt = { x: start.x, y: start.y + (down ? 14 : -8) };
    }
    return {
      from: edge.from,
      to: edge.to,
      label: edge.label,
      back: edge.back,
      path: roundedPath(points),
      labelAt,
    };
  });

  return { width, height, nodes, edges, columns };
}

// Besedilni opis diagrama za bralnike zaslona in za učence, ki raje berejo.
export function describeFlowchart(chart) {
  const byId = new Map(chart.nodes.map((node) => [node.id, node]));
  const layout = layoutFlowchart(chart, 640);
  const ordered = [...layout.nodes].sort((a, b) => a.layer - b.layer || a.order - b.order);
  return ordered.map((node) => ({
    id: node.id,
    label: node.label,
    type: NODE_TYPE_NAMES[node.type],
    next: chart.edges
      .filter((edge) => edge.from === node.id)
      .map((edge) => ({ label: edge.label, to: byId.get(edge.to).label })),
  }));
}
