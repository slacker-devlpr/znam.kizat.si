import { createContext, useContext } from 'react';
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
  const source = typeof children === 'string' ? fixMathDelimiters(children) : children;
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
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeKatex]}
          components={components}
        >
          {source}
        </ReactMarkdown>
      </StreamingContext.Provider>
    </Tag>
  );
}
