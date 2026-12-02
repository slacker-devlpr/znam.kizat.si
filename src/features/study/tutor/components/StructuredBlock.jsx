import { useMemo } from 'react';
import { BLOCKS, parseBlock } from '../lib/blocks.js';
import { Flowchart } from './Flowchart.jsx';
import { Graph } from './Graph.jsx';
import { Quiz } from './Quiz.jsx';

// Izriše strukturirani blok ali, dokler se odgovor še piše oziroma kadar so
// podatki neveljavni, razumljivo nadomestno vsebino.
export function StructuredBlock({ language, source, streaming = false, renderText }) {
  const result = useMemo(() => parseBlock(language, source), [language, source]);
  if (result.ok) {
    if (language === 'graph') return <Graph graph={result.data} />;
    if (language === 'quiz') return <Quiz key={source} quiz={result.data} renderText={renderText} />;
    return <Flowchart chart={result.data} />;
  }

  const block = BLOCKS[language];
  if (streaming) {
    return (
      <div className="tutor-block tutor-block--pending" aria-busy="true">
        {block.pending}
      </div>
    );
  }
  return (
    <div className="tutor-block tutor-block--invalid">
      <p>Tega elementa ({block.noun}) ni mogoče prikazati, ker podatki niso veljavni.</p>
      <details>
        <summary>Pokaži izvorne podatke</summary>
        <pre><code>{source}</code></pre>
      </details>
    </div>
  );
}
