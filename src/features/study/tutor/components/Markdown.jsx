import { createContext, useContext } from 'react';
import katex from 'katex';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { StructuredBlock } from './StructuredBlock.jsx';
import { BLOCK_CLASS_PATTERN } from '../lib/blocks.js';
import { fixMathDelimiters } from '../../shared/lib/utils.js';
import { CLOZE_TOKEN } from '../../shared/lib/richText.js';

// Oznaka, s katero pogled kartice »dopolni« v besedilu zamenja skriti odgovor.
// Narejena je kot inline koda, da jo Markdown parser ohrani nedotaknjeno tudi
// znotraj poudarjanja, seznamov in drugih elementov.
export { CLOZE_TOKEN };

function readLatexGroup(source, start) {
  if (source[start] !== '{') return null;
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '\\' && source[index + 1]) {
      index += 1;
      continue;
    }
    if (source[index] === '{') depth += 1;
    if (source[index] === '}' && --depth === 0) {
      return { value: source.slice(start + 1, index), end: index + 1 };
    }
  }
  return null;
}

const LATEX_TEXT_REPLACEMENTS = {
  cdot: ' · ',
  times: ' × ',
  pm: ' ± ',
  neq: ' ≠ ',
  leq: ' ≤ ',
  geq: ' ≥ ',
  approx: ' ≈ ',
  infty: '∞',
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  pi: 'π',
  sigma: 'σ',
  theta: 'θ',
  omega: 'ω',
};

function readableLatex(source) {
  let result = '';
  for (let index = 0; index < source.length;) {
    if (source[index] === '\\') {
      const slashRun = source.slice(index).match(/^\\+/);
      const commandStart = index + slashRun[0].length - 1;
      const command = source.slice(commandStart).match(/^\\([A-Za-z]+|.)/);
      if (command) {
        const name = command[1];
        const afterCommand = commandStart + command[0].length;
        if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
          const numeratorStart = source.slice(afterCommand).search(/\S/) + afterCommand;
          const numerator = readLatexGroup(source, numeratorStart);
          if (numerator) {
            const denominatorStart = source.slice(numerator.end).search(/\S/) + numerator.end;
            const denominator = readLatexGroup(source, denominatorStart);
            if (denominator) {
              result += `(${readableLatex(numerator.value)})/(${readableLatex(denominator.value)})`;
              index = denominator.end;
              continue;
            }
          }
        }
        if (['mathrm', 'mathbf', 'text', 'textrm', 'operatorname'].includes(name)) {
          const groupStart = source.slice(afterCommand).search(/\S/) + afterCommand;
          const group = readLatexGroup(source, groupStart);
          if (group) {
            result += readableLatex(group.value);
            index = group.end;
            continue;
          }
        }
        if (name === 'left' || name === 'right' || name === 'quad' || name === 'qquad') {
          index = afterCommand;
          continue;
        }
        if (name === ' ' || name === ',' || name === ';' || name === '!' || name === '\\') {
          result += ' ';
          index = afterCommand;
          continue;
        }
        if (LATEX_TEXT_REPLACEMENTS[name]) {
          result += LATEX_TEXT_REPLACEMENTS[name];
        } else if (/^[A-Za-z]+$/.test(name)) {
          result += name;
        } else {
          result += name;
        }
        index = afterCommand;
        continue;
      }
      result += ' ';
      index += slashRun[0].length;
      continue;
    }
    if (source[index] !== '{' && source[index] !== '}') {
      result += source[index] === '~' || source[index] === '&' ? ' ' : source[index];
    }
    index += 1;
  }
  return result.replace(/\s+/g, ' ').trim();
}

function remarkMathFallback() {
  return (tree) => {
    const visit = (parent) => {
      if (!Array.isArray(parent.children)) return;
      const children = [];
      for (const child of parent.children) {
        if (child.type === 'inlineMath' || child.type === 'math') {
          try {
            katex.renderToString(child.value, {
              displayMode: child.type === 'math',
              throwOnError: true,
            });
          } catch {
            const text = { type: 'text', value: readableLatex(child.value) };
            children.push(
              child.type === 'math'
                ? { type: 'paragraph', children: [text] }
                : text
            );
            continue;
          }
        }
        visit(child);
        children.push(child);
      }
      parent.children = children;
    };
    visit(tree);
  };
}

function ExternalLink({ node, ...props }) {
  return <a {...props} target="_blank" rel="noreferrer" />;
}

// V karticah povezave niso uporabne (kartica se ob dotiku obrne), zato jih
// prikažemo kot navadno besedilo.
function PlainLink({ children }) {
  return <span className="markdown__link">{children}</span>;
}

function TableWrap({ node, ...props }) {
  return (
    <div
      className="markdown__table-wrap"
      role="region"
      aria-label="Tabela; pomikajte se vodoravno za več stolpcev"
      tabIndex={0}
    >
      <table {...props} />
    </div>
  );
}

function makeCode(cloze) {
  return function Code({ node, className, children, ...props }) {
    if (cloze && String(children).trim() === CLOZE_TOKEN) {
      if (cloze.reveal) {
        return (
          <mark className={cloze.answerClassName || 'markdown__cloze-answer'}>
            {cloze.answer}
          </mark>
        );
      }
      return (
        <span
          className={cloze.blankClassName || 'markdown__cloze-blank'}
          aria-label="skriti odgovor"
        >
          {String(cloze.answer ?? '').replace(/[^\s]/g, '\u00a0')}
        </span>
      );
    }

    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  };
}

// Med pisanjem odgovora nedokončani strukturirani bloki (graf, kviz, diagram)
// namesto surovega JSON-a prikažejo oznako »pripravljam«.
const StreamingContext = createContext(false);

const renderInlineText = (text) => <Markdown variant="inline">{text}</Markdown>;

function BlockPre({ children: code }) {
  const streaming = useContext(StreamingContext);
  const match = BLOCK_CLASS_PATTERN.exec(code?.props?.className || '');
  if (match) {
    return (
      <StructuredBlock
        language={match[1]}
        source={String(code.props.children).trim()}
        streaming={streaming}
        renderText={renderInlineText}
      />
    );
  }
  return <pre>{code}</pre>;
}

function makeBlockComponents(variant, cloze) {
  return {
    a: variant === 'card' ? PlainLink : ExternalLink,
    table: TableWrap,
    pre: BlockPre,
    code: makeCode(cloze),
  };
}

// Brez cloze so komponente stabilne med izrisi, da interaktivni bloki (kviz)
// ob vsaki posodobitvi pogovora ne izgubijo stanja.
const blockComponentCache = new Map();
function blockComponentsFor(variant, cloze) {
  if (cloze) return makeBlockComponents(variant, cloze);
  if (!blockComponentCache.has(variant)) {
    blockComponentCache.set(variant, makeBlockComponents(variant, null));
  }
  return blockComponentCache.get(variant);
}

// Strnjena različica za sezname in vrstice, kjer mora ostati vse v isti vrstici
// (npr. predogled kartice v seznamu). Blokovne elemente zato izrišemo kot
// span elemente.
function makeInlineComponents(cloze) {
  const heading = ({ children }) => (
    <strong className="markdown__heading">{children}</strong>
  );

  return {
    a: PlainLink,
    p: ({ children }) => <span className="markdown__paragraph">{children}</span>,
    h1: heading,
    h2: heading,
    h3: heading,
    h4: heading,
    h5: heading,
    h6: heading,
    ul: ({ children }) => (
      <span className="markdown__list markdown__list--ul">{children}</span>
    ),
    ol: ({ children }) => (
      <span className="markdown__list markdown__list--ol">{children}</span>
    ),
    li: ({ children }) => <span className="markdown__list-item">{children}</span>,
    blockquote: ({ children }) => (
      <span className="markdown__quote">{children}</span>
    ),
    pre: ({ children }) => <span className="markdown__pre">{children}</span>,
    table: ({ children }) => <span className="markdown__table">{children}</span>,
    thead: ({ children }) => <>{children}</>,
    tbody: ({ children }) => <>{children}</>,
    tr: ({ children }) => <span className="markdown__row">{children}</span>,
    th: ({ children }) => (
      <span className="markdown__cell markdown__cell--head">{children}</span>
    ),
    td: ({ children }) => <span className="markdown__cell">{children}</span>,
    hr: () => <span className="markdown__rule" />,
    img: () => <span className="markdown__image">[slika]</span>,
    code: makeCode(cloze),
  };
}

// Skupni izris Markdowna in LaTeXa (KaTeX). `variant` določa, kako veliki so
// elementi: privzeto za pogovor s tutorjem, `card` za kartice in `inline` za
// strnjene vrstice seznamov.
export function Markdown({ children, variant = 'default', className = '', cloze = null, streaming = false }) {
  const source = typeof children === 'string'
    ? fixMathDelimiters(children, { streaming })
    : children;
  const isInline = variant === 'inline';
  const Tag = isInline ? 'span' : 'div';
  const classes = [
    'markdown',
    variant !== 'default' ? `markdown--${variant}` : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  const components = isInline
    ? makeInlineComponents(cloze)
    : blockComponentsFor(variant, cloze);

  return (
    <Tag className={classes}>
      <StreamingContext.Provider value={streaming}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath, remarkMathFallback]}
          rehypePlugins={[rehypeKatex]}
          components={components}
        >
          {source}
        </ReactMarkdown>
      </StreamingContext.Provider>
    </Tag>
  );
}
