import { SiteLink } from '../SiteLink.jsx';

const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

// Pretvori [besedilo](povezava) v prave povezave; ostalo ostane navadno besedilo.
export function RichText({ text }) {
  const nodes = [];
  let last = 0;
  let match;
  LINK.lastIndex = 0;
  while ((match = LINK.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const [, label, href] = match;
    const key = `${match.index}-${href}`;
    if (href.startsWith('/')) {
      nodes.push(
        <SiteLink key={key} to={href} className="text-link">
          {label}
        </SiteLink>
      );
    } else if (href.startsWith('mailto:')) {
      nodes.push(
        <a key={key} href={href} className="text-link">
          {label}
        </a>
      );
    } else {
      nodes.push(
        <a key={key} href={href} className="text-link" target="_blank" rel="noopener noreferrer">
          {label}
          <span className="sr-only"> (odpre se v novem zavihku)</span>
        </a>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
