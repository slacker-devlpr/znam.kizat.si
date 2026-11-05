import { Sparkles } from 'lucide-react';

export function TokenBadge({ remaining, total, onClick }) {
  // Ko kreditov zmanjka, značka preide v barvo napake (glej nav.css).
  const empty = remaining <= 0;

  return (
    <button
      type="button"
      className={`token-badge${empty ? ' token-badge--empty' : ''}`}
      onClick={onClick}
      aria-label={`AI krediti: ${remaining} od ${total}`}
    >
      <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
      <span>
        {remaining}/{total}
      </span>
    </button>
  );
}
