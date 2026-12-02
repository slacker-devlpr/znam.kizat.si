import { useId, useRef, useState } from 'react';
import {
  LINE_DASHES,
  MARKER_SHAPES,
  barBox,
  barMetrics,
  describeGraph,
  describePoint,
  formatNumber,
  graphTables,
  layoutGraph,
  listDataPoints,
  markerPoints,
  nearestPoint,
  pointPixel,
  scalesFor,
  shortLabel,
  splitLineSegments,
} from '../lib/graph.js';
import { useElementWidth } from '../lib/useElementWidth.js';

const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)'];
const MAX_LINE_MARKERS = 24;

function Marker({ shape, cx, cy, radius }) {
  const polygon = markerPoints(shape, cx, cy, radius);
  return polygon
    ? <polygon className="tutor-graph__point" points={polygon} />
    : <circle className="tutor-graph__point" cx={cx} cy={cy} r={radius} />;
}

function LegendSwatch({ type, index, showLineMarkers }) {
  const shape = MARKER_SHAPES[index % MARKER_SHAPES.length];
  return (
    <svg className="tutor-graph__swatch" width="28" height="14" viewBox="0 0 28 14" aria-hidden="true">
      {type === 'line' && (
        <>
          <line
            className="tutor-graph__line"
            x1="1"
            y1="7"
            x2="27"
            y2="7"
            strokeDasharray={LINE_DASHES[index % LINE_DASHES.length] || undefined}
          />
          {showLineMarkers && <Marker shape={shape} cx={14} cy={7} radius={3} />}
        </>
      )}
      {type === 'scatter' && <Marker shape={shape} cx={14} cy={7} radius={4.5} />}
      {type === 'bar' && <rect className="tutor-graph__bar" x="8" y="1" width="12" height="12" rx="3" />}
    </svg>
  );
}

function GraphSvg({ graph, layout, hidden, active, onInspect, onLeave, svgRef }) {
  const { width, height, margin, plotWidth, plotHeight, xTicks, yTicks, categoryLabels } = layout;
  const { x, y } = scalesFor(graph, layout);
  const baseline = y(Math.max(graph.minY, Math.min(0, graph.maxY)));
  const clipId = `graph-plot-${useId().replace(/:/g, '')}`;
  const slot = graph.hasBars ? barMetrics(graph, layout).slot : 0;
  const barWidth = graph.hasBars ? barMetrics(graph, layout).barWidth : 0;
  const showBarValues = graph.hasBars && barWidth >= 24;
  const multiple = graph.series.length > 1;
  const activePosition = active ? pointPixel(graph, layout, active) : null;

  const inspect = (event) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || !box.width || !box.height) return;
    onInspect(
      ((event.clientX - box.left) / box.width) * width,
      ((event.clientY - box.top) / box.height) * height
    );
  };

  return (
    <svg
      ref={svgRef}
      className="tutor-graph__svg"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={graph.title}
    >
      <title>{graph.title}</title>
      <desc>{describeGraph(graph)}</desc>
      <defs>
        <clipPath id={clipId}>
          <rect x={margin.left - 6} y={margin.top - 6} width={plotWidth + 12} height={plotHeight + 12} />
        </clipPath>
      </defs>
      {xTicks.map((tick) => (
        <g key={`x-${tick}`}>
          <line className="tutor-graph__grid" x1={x(tick)} y1={margin.top} x2={x(tick)} y2={height - margin.bottom} />
          <text className="tutor-graph__tick" x={x(tick)} y={height - margin.bottom + 18} textAnchor="middle">
            {formatNumber(tick)}
          </text>
        </g>
      ))}
      {graph.hasBars && graph.categories.map((category, index) => {
        if (index % categoryLabels.step !== 0) return null;
        const tickX = margin.left + (index + 0.5) * slot;
        const tickY = height - margin.bottom + 18;
        return (
          <text
            key={category}
            className="tutor-graph__tick"
            x={tickX}
            y={tickY}
            textAnchor={categoryLabels.rotate ? 'end' : 'middle'}
            transform={categoryLabels.rotate ? `rotate(-35 ${tickX} ${tickY - 4})` : undefined}
          >
            {shortLabel(category, categoryLabels.limit)}
            <title>{category}</title>
          </text>
        );
      })}
      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line className="tutor-graph__grid" x1={margin.left} y1={y(tick)} x2={width - margin.right} y2={y(tick)} />
          <text className="tutor-graph__tick" x={margin.left - 8} y={y(tick) + 4} textAnchor="end">
            {formatNumber(tick)}
          </text>
        </g>
      ))}
      <line className="tutor-graph__axis" x1={margin.left} y1={baseline} x2={width - margin.right} y2={baseline} />
      {!graph.hasBars && (
        <line
          className="tutor-graph__axis"
          x1={x(Math.max(graph.minX, Math.min(0, graph.maxX)))}
          y1={margin.top}
          x2={x(Math.max(graph.minX, Math.min(0, graph.maxX)))}
          y2={height - margin.bottom}
        />
      )}
      <g clipPath={`url(#${clipId})`}>
        {graph.series.map((item, seriesIndex) => {
          if (hidden.has(seriesIndex)) return null;
          const shape = MARKER_SHAPES[seriesIndex % MARKER_SHAPES.length];
          return (
            <g key={`${item.name}-${seriesIndex}`} className="tutor-graph__series" style={{ '--series-color': COLORS[seriesIndex] }}>
              {item.type === 'line' && splitLineSegments(item.points).map((segment, segmentIndex) => (
                <polyline
                  key={`segment-${segmentIndex}`}
                  className="tutor-graph__line"
                  strokeDasharray={multiple ? LINE_DASHES[seriesIndex] || undefined : undefined}
                  points={segment.map((point) => `${x(point.x)},${y(point.y)}`).join(' ')}
                />
              ))}
              {item.type === 'line' && item.points.length <= MAX_LINE_MARKERS && item.points.map((point, pointIndex) => point && (
                <Marker key={`m-${pointIndex}`} shape={shape} cx={x(point.x)} cy={y(point.y)} radius={3.5} />
              ))}
              {item.type === 'bar' && item.points.map((point, pointIndex) => {
                const box = barBox(graph, layout, seriesIndex, point);
                const isActive = active?.seriesIndex === seriesIndex && active?.pointIndex === pointIndex;
                return (
                  <rect
                    key={`${point.x}-${pointIndex}`}
                    className={`tutor-graph__bar${isActive ? ' tutor-graph__bar--active' : ''}`}
                    x={box.left}
                    y={box.top}
                    width={barWidth}
                    height={box.height}
                    rx="3"
                  />
                );
              })}
              {item.type === 'scatter' && item.points.map((point, pointIndex) => point && (
                <Marker key={`${point.x}-${point.y}-${pointIndex}`} shape={shape} cx={x(point.x)} cy={y(point.y)} radius={4.5} />
              ))}
            </g>
          );
        })}
      </g>
      {showBarValues && graph.series.map((item, seriesIndex) => !hidden.has(seriesIndex) && item.points.map((point, pointIndex) => {
        const box = barBox(graph, layout, seriesIndex, point);
        return (
          <text
            key={`value-${seriesIndex}-${pointIndex}`}
            className="tutor-graph__value"
            x={box.left + barWidth / 2}
            y={point.y >= 0 ? box.top - 4 : box.top + box.height + 12}
            textAnchor="middle"
          >
            {formatNumber(point.y, 3)}
          </text>
        );
      }))}
      {activePosition && !graph.hasBars && (
        <g className="tutor-graph__active" style={{ '--series-color': COLORS[active.seriesIndex] }} pointerEvents="none">
          <line
            className="tutor-graph__guide"
            x1={activePosition.x}
            y1={margin.top}
            x2={activePosition.x}
            y2={height - margin.bottom}
          />
          <circle className="tutor-graph__ring" cx={activePosition.x} cy={activePosition.y} r="8" />
        </g>
      )}
      <rect
        className="tutor-graph__hit"
        x={margin.left}
        y={margin.top}
        width={plotWidth}
        height={plotHeight}
        onPointerMove={(event) => event.pointerType === 'mouse' && inspect(event)}
        onPointerDown={inspect}
        onPointerLeave={(event) => event.pointerType === 'mouse' && onLeave()}
      />
      <text className="tutor-graph__label" x={margin.left + plotWidth / 2} y={height - 8} textAnchor="middle">
        {graph.xLabel}
      </text>
      <text
        className="tutor-graph__label"
        x="14"
        y={margin.top + plotHeight / 2}
        textAnchor="middle"
        transform={`rotate(-90 14 ${margin.top + plotHeight / 2})`}
      >
        {graph.yLabel}
      </text>
    </svg>
  );
}

function GraphLegend({ graph, hidden, onToggle }) {
  const visibleCount = graph.series.length - hidden.size;
  return (
    <ul className="tutor-graph__legend" aria-label="Legenda">
      {graph.series.map((item, index) => {
        const isHidden = hidden.has(index);
        return (
          <li key={`${item.name}-${index}`} style={{ '--series-color': COLORS[index] }}>
            <button
              type="button"
              className={`tutor-graph__legend-item${isHidden ? ' tutor-graph__legend-item--off' : ''}`}
              aria-pressed={!isHidden}
              disabled={!isHidden && visibleCount === 1}
              title={isHidden ? 'Prikaži niz' : 'Skrij niz'}
              onClick={() => onToggle(index)}
            >
              <LegendSwatch type={item.type} index={index} showLineMarkers={item.points.length <= MAX_LINE_MARKERS} />
              <span>{item.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function GraphData({ graph }) {
  return (
    <details className="tutor-graph__data">
      <summary>Besedilni opis in podatki</summary>
      <p>{describeGraph(graph)}</p>
      <div data-speech-skip="true">
        {graphTables(graph).map((table) => (
          <div key={table.key} className="markdown__table-wrap">
            <table>
              <caption>{table.caption}</caption>
              <thead>
                <tr>{table.head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
            {table.truncated && <p>Prikazanih je le prvih {table.rows.length} točk.</p>}
          </div>
        ))}
      </div>
    </details>
  );
}

export function Graph({ graph }) {
  const [plotRef, width] = useElementWidth();
  const svgRef = useRef(null);
  const [hidden, setHidden] = useState(() => new Set());
  const [activeKey, setActiveKey] = useState(null);
  const [equalScale, setEqualScale] = useState(false);
  const layout = layoutGraph(graph, width, equalScale);

  const points = listDataPoints(graph).filter((point) => !hidden.has(point.seriesIndex));
  const keyOf = (point) => `${point.seriesIndex}:${point.pointIndex}`;
  const active = points.find((point) => keyOf(point) === activeKey) || null;
  const activeIndex = active ? points.indexOf(active) : -1;

  const select = (index) => setActiveKey(points[index] ? keyOf(points[index]) : null);
  const inspect = (px, py) => select(
    nearestPoint(points.map((point) => pointPixel(graph, layout, point)), px, py)
  );

  const onKeyDown = (event) => {
    if (!points.length) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      select(activeIndex < 0
        ? (step > 0 ? 0 : points.length - 1)
        : (activeIndex + step + points.length) % points.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      select(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      select(points.length - 1);
    } else if (event.key === 'Escape') {
      setActiveKey(null);
    }
  };

  const toggleSeries = (index) => {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else if (next.size < graph.series.length - 1) next.add(index);
      return next;
    });
  };

  return (
    <figure className="tutor-graph">
      <figcaption className="tutor-graph__title">{graph.title}</figcaption>
      <div
        ref={plotRef}
        className="tutor-graph__plot"
        tabIndex={0}
        role="group"
        aria-label={`${graph.title}. Za pregled točk uporabite puščice levo in desno.`}
        onKeyDown={onKeyDown}
        onBlur={() => setActiveKey(null)}
      >
        <GraphSvg
          graph={graph}
          layout={layout}
          hidden={hidden}
          active={active}
          onInspect={inspect}
          onLeave={() => setActiveKey(null)}
          svgRef={svgRef}
        />
      </div>
      <div className="tutor-graph__controls">
        <p
          className={`tutor-graph__readout${active ? ' tutor-graph__readout--active' : ''}`}
          role="status"
          data-speech-skip="true"
        >
          {active ? describePoint(graph, active) : (
            <>
              <span className="tutor-graph__hint--touch">Dotaknite se grafa za podatke.</span>
              <span className="tutor-graph__hint--hover">Premaknite miško po grafu za podatke.</span>
            </>
          )}
        </p>
        {!graph.hasBars && (
          <button
            type="button"
            className="tutor-graph__scale"
            aria-pressed={equalScale}
            onClick={() => setEqualScale((value) => !value)}
          >
            Enako merilo osi
          </button>
        )}
      </div>
      {graph.series.length > 1 && <GraphLegend graph={graph} hidden={hidden} onToggle={toggleSeries} />}
      <GraphData graph={graph} />
    </figure>
  );
}
