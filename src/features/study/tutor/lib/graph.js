export const MAX_SERIES = 6;
export const MAX_POINTS = 500;
export const MAX_ABS_VALUE = 1e12;
export const MAX_BAR_CATEGORIES = 12;

const SERIES_TYPES = ['line', 'scatter', 'bar'];
const TYPE_NAMES = { line: 'črtni', scatter: 'točkovni', bar: 'stolpčni' };

export function niceStep(range, target = 5) {
  const roughStep = range / target;
  if (!Number.isFinite(roughStep) || roughStep <= 0) return range;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  if (!Number.isFinite(magnitude) || magnitude === 0) return roughStep;
  const fraction = roughStep / magnitude;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * magnitude;
}

export function ticksFor(min, max, target = 5) {
  const step = niceStep(max - min, target);
  const first = Math.ceil(min / step) * step;
  const ticks = [];
  for (let value = first; value <= max + step * 1e-8 && ticks.length < 12; value += step) {
    ticks.push(Number(value.toPrecision(12)));
  }
  return ticks;
}

let numberFormats = null;

// Števila se izpišejo s slovenskimi pravili (decimalna vejica); zelo velika in
// zelo majhna števila ostanejo v znanstvenem zapisu.
export function formatNumber(value, digits = 4) {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e15 || abs < 1e-6) {
    return Number(value.toPrecision(digits)).toString().replace('.', ',');
  }
  numberFormats ??= new Map();
  if (!numberFormats.has(digits)) {
    numberFormats.set(digits, new Intl.NumberFormat('sl-SI', { maximumSignificantDigits: digits }));
  }
  return numberFormats.get(digits).format(value);
}

export function shortLabel(value, limit) {
  const text = typeof value === 'string' ? value : String(value);
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function cleanLabel(value, fallback, limit = 80) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : fallback;
}

function validRange(range) {
  return (
    Array.isArray(range) &&
    range.length === 2 &&
    range.every((value) => Number.isFinite(value) && Math.abs(value) <= MAX_ABS_VALUE) &&
    range[0] < range[1]
  );
}

function normalizePoint(point, type) {
  if (type === 'bar') {
    if (
      !Array.isArray(point) ||
      point.length !== 2 ||
      typeof point[0] !== 'string' ||
      !point[0].trim() ||
      !Number.isFinite(point[1]) ||
      Math.abs(point[1]) > MAX_ABS_VALUE
    ) {
      return undefined;
    }
    return { x: point[0].trim().slice(0, 40), y: point[1] };
  }

  if (Array.isArray(point) && point.length === 2 && point[0] === null && point[1] === null) {
    return type === 'line' ? null : undefined;
  }
  if (!Array.isArray(point) || point.length !== 2) return undefined;
  const [x, y] = point;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > MAX_ABS_VALUE ||
    Math.abs(y) > MAX_ABS_VALUE
  ) {
    return undefined;
  }
  return { x, y };
}

// Vrne očiščen graf ali null, če model ni ustvaril veljavnih podatkov.
export function normalizeGraph(graph) {
  if (!graph || typeof graph !== 'object' || !Array.isArray(graph.series)) return null;
  if (graph.series.length === 0 || graph.series.length > MAX_SERIES) return null;
  if (graph.xRange != null && !validRange(graph.xRange)) return null;
  if (graph.yRange != null && !validRange(graph.yRange)) return null;

  const series = graph.series.map((item, index) => {
    if (!item || !Array.isArray(item.points) || item.points.length === 0 || item.points.length > MAX_POINTS) {
      return null;
    }

    if (item.type != null && !SERIES_TYPES.includes(item.type)) return null;
    const type = ['scatter', 'bar'].includes(item.type) ? item.type : 'line';
    const points = item.points.map((point) => normalizePoint(point, type));

    if (points.some((point) => point === undefined)) return null;
    if (type === 'line' && points.filter(Boolean).length < 2) return null;
    if (type === 'scatter' && points.length === 0) return null;
    return {
      name: cleanLabel(item.name, `Niz ${index + 1}`, 40) || `Niz ${index + 1}`,
      type,
      points,
    };
  });
  if (series.some((item) => !item)) return null;

  const hasBars = series.some((item) => item.type === 'bar');
  if (hasBars && series.some((item) => item.type !== 'bar')) return null;
  if (hasBars && graph.xRange != null) return null;
  if (hasBars && graph.yRange && (graph.yRange[0] > 0 || graph.yRange[1] < 0)) return null;
  if (
    hasBars &&
    series.some((item) => new Set(item.points.map((point) => point.x)).size !== item.points.length)
  ) {
    return null;
  }

  let minX;
  let maxX;
  let minY;
  let maxY;
  let categories = [];
  if (hasBars) {
    categories = [...new Set(series.flatMap((item) => item.points.map((point) => point.x)))];
    if (categories.length > MAX_BAR_CATEGORIES) return null;
    const values = series.flatMap((item) => item.points.map((point) => point.y));
    minX = 0;
    maxX = categories.length;
    minY = Math.min(0, ...values);
    maxY = Math.max(0, ...values);
    if (minY === maxY) {
      minY = -1;
      maxY = 1;
    } else {
      // Prostor za številske oznake nad stolpci.
      if (maxY > 0) maxY += (maxY - minY) * 0.08;
      if (minY < 0) minY -= (maxY - minY) * 0.08;
    }
  } else {
    const points = series.flatMap((item) => item.points.filter(Boolean));
    minX = Math.min(...points.map((point) => point.x));
    maxX = Math.max(...points.map((point) => point.x));
    minY = Math.min(...points.map((point) => point.y));
    maxY = Math.max(...points.map((point) => point.y));

    if (minX === maxX) {
      const padding = Math.abs(minX) * 0.1 || 1;
      minX -= padding;
      maxX += padding;
    }
    if (minY === maxY) {
      const padding = Math.abs(minY) * 0.1 || 1;
      minY -= padding;
      maxY += padding;
    } else {
      const padding = (maxY - minY) * 0.08;
      minY -= padding;
      maxY += padding;
    }
  }

  if (graph.xRange) [minX, maxX] = graph.xRange;
  if (graph.yRange) [minY, maxY] = graph.yRange;

  return {
    title: cleanLabel(graph.title, 'Graf'),
    xLabel: cleanLabel(graph.xLabel, hasBars ? 'Kategorija' : 'x', 40),
    yLabel: cleanLabel(graph.yLabel, 'y', 40),
    series,
    categories,
    hasBars,
    minX,
    maxX,
    minY,
    maxY,
  };
}

export function splitLineSegments(points) {
  return points.reduce((segments, point) => {
    if (!point) {
      if (segments[segments.length - 1].length > 0) segments.push([]);
    } else {
      segments[segments.length - 1].push(point);
    }
    return segments;
  }, [[]]).filter((segment) => segment.length > 1);
}

const MIN_WIDTH = 260;
const MAX_WIDTH = 900;
const CHAR_WIDTH = 6.6;

// Izračuna merila grafa glede na dejansko širino, da besedilo ostane berljivo
// tudi na telefonu (SVG se ne pomanjša, ampak se prilagodi širini).
export function layoutGraph(graph, containerWidth = 640, equalScale = false) {
  const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, containerWidth || 640)));
  const height = Math.round(Math.min(420, Math.max(240, width * 0.6)));
  const yLabels = ticksFor(graph.minY, graph.maxY, Math.max(3, Math.round(height / 60)))
    .map((tick) => formatNumber(tick));
  const longestY = Math.max(1, ...yLabels.map((label) => label.length));
  const margin = {
    top: 16,
    right: width < 420 ? 12 : 20,
    bottom: 58,
    left: Math.round(longestY * CHAR_WIDTH + 36),
  };
  let plotWidth = width - margin.left - margin.right;
  let categoryLabels = null;
  if (graph.hasBars) {
    const slot = plotWidth / graph.categories.length;
    const fit = Math.floor((slot - 4) / CHAR_WIDTH);
    const longest = Math.max(...graph.categories.map((category) => category.length));
    if (fit >= Math.min(longest, 8)) {
      categoryLabels = { rotate: false, limit: Math.min(fit, 24), step: 1 };
    } else {
      const lineHeight = 15;
      categoryLabels = { rotate: true, limit: 14, step: Math.max(1, Math.ceil(lineHeight / slot)) };
      margin.bottom += 36;
    }
  }
  let plotHeight = height - margin.top - margin.bottom;
  if (equalScale && !graph.hasBars) {
    const xSpan = graph.maxX - graph.minX;
    const ySpan = graph.maxY - graph.minY;
    const ratio = xSpan / ySpan;
    const scaledWidth = ratio < plotWidth / plotHeight
      ? Math.max(1e-8, plotHeight * ratio)
      : plotWidth;
    const scaledHeight = ratio >= plotWidth / plotHeight
      ? Math.max(1e-8, plotWidth / ratio)
      : plotHeight;
    const horizontalInset = (plotWidth - scaledWidth) / 2;
    const verticalInset = (plotHeight - scaledHeight) / 2;
    margin.left += horizontalInset;
    margin.right += horizontalInset;
    margin.top += verticalInset;
    margin.bottom += verticalInset;
    plotWidth = scaledWidth;
    plotHeight = scaledHeight;
  }
  const xTicks = graph.hasBars
    ? []
    : ticksFor(graph.minX, graph.maxX, Math.max(2, Math.floor(plotWidth / 80)));
  const yTicks = ticksFor(graph.minY, graph.maxY, Math.max(3, Math.round(plotHeight / 50)));
  return { width, height, margin, plotWidth, plotHeight, xTicks, yTicks, categoryLabels };
}

// Točke, ki jih lahko uporabnik pregleda z miško, dotikom ali tipkovnico.
export function listDataPoints(graph) {
  const result = [];
  graph.series.forEach((series, seriesIndex) => {
    series.points.forEach((point, pointIndex) => {
      if (!point) return;
      result.push({
        seriesIndex,
        pointIndex,
        series: series.name,
        type: series.type,
        x: point.x,
        y: point.y,
        order: series.type === 'bar' ? graph.categories.indexOf(point.x) : point.x,
      });
    });
  });
  return result.sort((a, b) => a.order - b.order || a.seriesIndex - b.seriesIndex || a.pointIndex - b.pointIndex);
}

export function describePoint(graph, point) {
  const y = formatNumber(point.y, 6);
  if (point.type === 'bar') return `${point.series} – ${point.x}: ${y}`;
  return `${point.series}: ${graph.xLabel} = ${formatNumber(point.x, 6)}, ${graph.yLabel} = ${y}`;
}

// Indeks najbližje točke (v pikslih) ali -1, če točk ni.
export function nearestPoint(positions, x, y) {
  let best = -1;
  let bestDistance = Infinity;
  positions.forEach((position, index) => {
    const distance = (position.x - x) ** 2 + (position.y - y) ** 2;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

export function describeGraph(graph) {
  const types = new Set(graph.series.map((item) => item.type));
  const kind = types.size === 1 ? `${TYPE_NAMES[graph.series[0].type]} graf` : 'Kombiniran graf';
  const names = graph.series.map((item) => item.name).join(', ');
  const count = graph.series.length;
  const noun = count === 1 ? 'niz' : count === 2 ? 'niza' : count <= 4 ? 'nize' : 'nizov';
  const parts = [`${kind[0].toUpperCase()}${kind.slice(1)}: ${graph.title}.`, `${count} ${noun}: ${names}.`];
  if (graph.hasBars) {
    parts.push(`Kategorije (${graph.xLabel}): ${graph.categories.join(', ')}.`);
  } else {
    parts.push(`Os x (${graph.xLabel}) od ${formatNumber(graph.minX)} do ${formatNumber(graph.maxX)}.`);
  }
  parts.push(`Os y (${graph.yLabel}) od ${formatNumber(graph.minY)} do ${formatNumber(graph.maxY)}.`);
  return parts.join(' ');
}

const MAX_TABLE_ROWS = 60;

// Podatki za dostopno tabelo; za velike nize se prikaže le začetek.
export function graphTables(graph) {
  if (graph.hasBars) {
    return [{
      key: 'bars',
      caption: graph.title,
      head: [graph.xLabel, ...graph.series.map((item) => item.name)],
      rows: graph.categories.map((category) => [
        category,
        ...graph.series.map((item) => {
          const point = item.points.find((entry) => entry.x === category);
          return point ? formatNumber(point.y, 6) : '–';
        }),
      ]),
      truncated: false,
    }];
  }
  return graph.series.map((item, index) => {
    const points = item.points.filter(Boolean);
    return {
      key: `series-${index}`,
      caption: item.name,
      head: [graph.xLabel, graph.yLabel],
      rows: points.slice(0, MAX_TABLE_ROWS).map((point) => [formatNumber(point.x, 6), formatNumber(point.y, 6)]),
      truncated: points.length > MAX_TABLE_ROWS,
    };
  });
}

export function scalesFor(graph, layout) {
  const { margin, plotWidth, plotHeight } = layout;
  return {
    x: (value) => margin.left + ((value - graph.minX) / (graph.maxX - graph.minX)) * plotWidth,
    y: (value) => margin.top + ((graph.maxY - value) / (graph.maxY - graph.minY)) * plotHeight,
  };
}

export function barMetrics(graph, layout) {
  const slot = layout.plotWidth / graph.categories.length;
  return { slot, barWidth: Math.min(56, (slot * 0.8) / graph.series.length) };
}

export function barBox(graph, layout, seriesIndex, point) {
  const { y } = scalesFor(graph, layout);
  const { slot, barWidth } = barMetrics(graph, layout);
  const groupWidth = barWidth * graph.series.length;
  const categoryIndex = graph.categories.indexOf(point.x);
  const top = y(Math.max(0, point.y));
  const bottom = y(Math.min(0, point.y));
  return {
    left: layout.margin.left + (categoryIndex + 0.5) * slot - groupWidth / 2 + seriesIndex * barWidth,
    top,
    height: Math.max(1, bottom - top),
  };
}

// Položaj točke v pikslih, uporabljen za iskanje najbližje točke in označbo.
export function pointPixel(graph, layout, point) {
  if (graph.hasBars) {
    const box = barBox(graph, layout, point.seriesIndex, point);
    return { x: box.left + barMetrics(graph, layout).barWidth / 2, y: box.top + box.height / 2 };
  }
  const { x, y } = scalesFor(graph, layout);
  return { x: x(point.x), y: y(point.y) };
}

export const MARKER_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon'];
export const LINE_DASHES = ['', '9 5', '2 5', '10 4 2 4', '5 3', '1 6'];

function regularPolygon(sides, cx, cy, radius) {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / sides;
    return `${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
}

// Oblike točk se razlikujejo po nizih, da barva ni edino razlikovalno sredstvo.
export function markerPoints(shape, cx, cy, radius) {
  switch (shape) {
    case 'square': {
      const half = radius * 0.9;
      return `${cx - half},${cy - half} ${cx + half},${cy - half} ${cx + half},${cy + half} ${cx - half},${cy + half}`;
    }
    case 'triangle': return regularPolygon(3, cx, cy + radius * 0.15, radius * 1.25);
    case 'diamond': return regularPolygon(4, cx, cy, radius * 1.3);
    case 'pentagon': return regularPolygon(5, cx, cy, radius * 1.15);
    case 'hexagon': return regularPolygon(6, cx, cy, radius * 1.1);
    default: return null;
  }
}
