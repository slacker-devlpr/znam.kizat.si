const WIDTH = 640;
const HEIGHT = 360;
const MARGIN = { top: 24, right: 20, bottom: 56, left: 64 };
const COLORS = ['var(--accent)', '#e07a5f', '#3d9970', '#8e6cce', '#d2a12e', '#3887a8'];
const MAX_SERIES = 6;
const MAX_POINTS = 500;

function niceStep(range) {
  const roughStep = range / 5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const fraction = roughStep / magnitude;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * magnitude;
}

function ticksFor(min, max) {
  const step = niceStep(max - min);
  const first = Math.ceil(min / step) * step;
  const ticks = [];
  for (let value = first; value <= max + step * 1e-8 && ticks.length < 8; value += step) {
    ticks.push(Number(value.toPrecision(12)));
  }
  return ticks;
}

function formatTick(value) {
  return Number(value.toPrecision(4)).toString();
}

function cleanLabel(value, fallback, limit = 80) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : fallback;
}

function normalizeGraph(graph) {
  if (!graph || typeof graph !== 'object' || !Array.isArray(graph.series)) return null;
  if (graph.series.length === 0 || graph.series.length > MAX_SERIES) return null;

  const series = graph.series.map((item, index) => {
    if (!item || !Array.isArray(item.points) || item.points.length < 2 || item.points.length > MAX_POINTS) {
      return null;
    }
    const points = item.points.map((point) => {
      if (!Array.isArray(point) || point.length !== 2) return null;
      const [x, y] = point;
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    });
    if (points.some((point) => !point)) return null;
    return {
      name: cleanLabel(item.name, `Niz ${index + 1}`, 40) || `Niz ${index + 1}`,
      points,
    };
  });
  if (series.some((item) => !item)) return null;

  const points = series.flatMap((item) => item.points);
  let minX = Math.min(...points.map((point) => point.x));
  let maxX = Math.max(...points.map((point) => point.x));
  let minY = Math.min(...points.map((point) => point.y));
  let maxY = Math.max(...points.map((point) => point.y));

  if (minX === maxX) {
    minX -= 1;
    maxX += 1;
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

  return {
    title: cleanLabel(graph.title, 'Graf'),
    xLabel: cleanLabel(graph.xLabel, 'x', 40),
    yLabel: cleanLabel(graph.yLabel, 'y', 40),
    series,
    minX,
    maxX,
    minY,
    maxY,
  };
}

function GraphSvg({ graph }) {
  const plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (value) => MARGIN.left + ((value - graph.minX) / (graph.maxX - graph.minX)) * plotWidth;
  const y = (value) => MARGIN.top + ((graph.maxY - value) / (graph.maxY - graph.minY)) * plotHeight;
  const xTicks = ticksFor(graph.minX, graph.maxX);
  const yTicks = ticksFor(graph.minY, graph.maxY);

  return (
    <svg
      className="tutor-graph__svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={graph.title}
    >
      <title>{graph.title}</title>
      {xTicks.map((tick) => (
        <g key={`x-${tick}`}>
          <line className="tutor-graph__grid" x1={x(tick)} y1={MARGIN.top} x2={x(tick)} y2={HEIGHT - MARGIN.bottom} />
          <text className="tutor-graph__tick" x={x(tick)} y={HEIGHT - MARGIN.bottom + 20} textAnchor="middle">
            {formatTick(tick)}
          </text>
        </g>
      ))}
      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line className="tutor-graph__grid" x1={MARGIN.left} y1={y(tick)} x2={WIDTH - MARGIN.right} y2={y(tick)} />
          <text className="tutor-graph__tick" x={MARGIN.left - 10} y={y(tick) + 4} textAnchor="end">
            {formatTick(tick)}
          </text>
        </g>
      ))}
      <line className="tutor-graph__axis" x1={MARGIN.left} y1={y(Math.max(graph.minY, Math.min(0, graph.maxY)))} x2={WIDTH - MARGIN.right} y2={y(Math.max(graph.minY, Math.min(0, graph.maxY)))} />
      <line className="tutor-graph__axis" x1={x(Math.max(graph.minX, Math.min(0, graph.maxX)))} y1={MARGIN.top} x2={x(Math.max(graph.minX, Math.min(0, graph.maxX)))} y2={HEIGHT - MARGIN.bottom} />
      {graph.series.map((item, index) => (
        <g key={item.name} className="tutor-graph__series" style={{ '--series-color': COLORS[index] }}>
          <polyline
            className="tutor-graph__line"
            points={item.points.map((point) => `${x(point.x)},${y(point.y)}`).join(' ')}
          />
          {item.points.map((point, pointIndex) => (
            <circle
              key={`${point.x}-${point.y}-${pointIndex}`}
              className="tutor-graph__point"
              cx={x(point.x)}
              cy={y(point.y)}
              r="2.5"
            />
          ))}
        </g>
      ))}
      <text className="tutor-graph__label" x={MARGIN.left + plotWidth / 2} y={HEIGHT - 8} textAnchor="middle">
        {graph.xLabel}
      </text>
      <text
        className="tutor-graph__label"
        x="16"
        y={MARGIN.top + plotHeight / 2}
        textAnchor="middle"
        transform={`rotate(-90 16 ${MARGIN.top + plotHeight / 2})`}
      >
        {graph.yLabel}
      </text>
    </svg>
  );
}

export function Graph({ source }) {
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    return <pre className="tutor-graph__invalid"><code>{source}</code></pre>;
  }

  const graph = normalizeGraph(parsed);
  if (!graph) return <pre className="tutor-graph__invalid"><code>{source}</code></pre>;

  return (
    <figure className="tutor-graph">
      <figcaption className="tutor-graph__title">{graph.title}</figcaption>
      <GraphSvg graph={graph} />
      {graph.series.length > 1 && (
        <ul className="tutor-graph__legend">
          {graph.series.map((item, index) => (
            <li key={`${item.name}-${index}`} style={{ '--series-color': COLORS[index] }}>
              <span className="tutor-graph__legend-marker" aria-hidden="true" />
              {item.name}
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
