import { useId } from 'react';
import { describeFlowchart, layoutFlowchart } from '../lib/flowchart.js';
import { useElementWidth } from '../lib/useElementWidth.js';

const LINE_HEIGHT = 17;

function NodeShape({ node }) {
  if (node.type === 'decision') {
    const inset = 22;
    const points = [
      [node.x + inset, node.y],
      [node.x + node.w - inset, node.y],
      [node.x + node.w, node.y + node.h / 2],
      [node.x + node.w - inset, node.y + node.h],
      [node.x + inset, node.y + node.h],
      [node.x, node.y + node.h / 2],
    ].map((point) => point.join(',')).join(' ');
    return <polygon className="tutor-flow__shape" points={points} />;
  }
  return (
    <rect
      className="tutor-flow__shape"
      x={node.x}
      y={node.y}
      width={node.w}
      height={node.h}
      rx={node.type === 'process' ? 10 : node.h / 2}
    />
  );
}

function FlowchartSvg({ chart, layout }) {
  const markerId = `flow-arrow-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className="tutor-flow__svg"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width={layout.width}
      height={layout.height}
      role="img"
      aria-label={`${chart.title}. Besedilni opis je pod diagramom.`}
    >
      <title>{chart.title}</title>
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="9"
          markerHeight="9"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path className="tutor-flow__arrow" d="M0,0 L10,5 L0,10 z" />
        </marker>
      </defs>
      {layout.edges.map((edge, index) => (
        <path
          key={`edge-${index}`}
          className={`tutor-flow__edge${edge.back ? ' tutor-flow__edge--back' : ''}`}
          d={edge.path}
          markerEnd={`url(#${markerId})`}
        />
      ))}
      {layout.nodes.map((node) => (
        <g key={node.id} className={`tutor-flow__node tutor-flow__node--${node.type}`}>
          <title>{node.label}</title>
          <NodeShape node={node} />
          <text className="tutor-flow__label" textAnchor="middle">
            {node.lines.map((line, index) => (
              <tspan
                key={index}
                x={node.x + node.w / 2}
                y={node.y + node.h / 2 + (index - (node.lines.length - 1) / 2) * LINE_HEIGHT}
                dominantBaseline="central"
              >
                {line}
              </tspan>
            ))}
          </text>
        </g>
      ))}
      {layout.edges.map((edge, index) => edge.label && (
        <text
          key={`label-${index}`}
          className="tutor-flow__edge-label"
          x={edge.labelAt.x + 4}
          y={edge.labelAt.y}
          textAnchor="start"
        >
          {edge.label}
        </text>
      ))}
    </svg>
  );
}

function FlowchartText({ chart }) {
  return (
    <details className="tutor-flow__text">
      <summary>Besedilni opis diagrama</summary>
      <ol>
        {describeFlowchart(chart).map((step) => (
          <li key={step.id}>
            <strong>{step.label}</strong> ({step.type}).{' '}
            {step.next.length === 0
              ? 'Tu se pot konča.'
              : `Naprej: ${step.next.map((next) => (next.label ? `${next.label} → ${next.to}` : next.to)).join('; ')}.`}
          </li>
        ))}
      </ol>
    </details>
  );
}

export function Flowchart({ chart }) {
  const [ref, width] = useElementWidth();
  const layout = layoutFlowchart(chart, width);
  return (
    <figure className="tutor-flow">
      <figcaption className="tutor-flow__title">{chart.title}</figcaption>
      <div ref={ref} className="tutor-flow__canvas">
        <FlowchartSvg chart={chart} layout={layout} />
      </div>
      <FlowchartText chart={chart} />
    </figure>
  );
}
