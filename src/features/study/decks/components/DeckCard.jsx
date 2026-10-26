import { MoreVertical, Play } from 'lucide-react';
import { ProgressBar } from '../../practice/components/ProgressBar.jsx';
import { deckProgress } from '../../shared/content.js';
import { cardCountLabel } from '../../shared/lib/utils.js';

export function DeckCard({ deck, onClick, onOptions, onPractice }) {
  const p = deckProgress(deck);
  const countLabel = cardCountLabel(deck.cards.length);

  return (
    <div className="deckcard">
      <div
        className="deckcard__hit"
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
      >
        <h3 className="deckcard__name">{deck.name}</h3>
        <p className="deckcard__meta">{countLabel}</p>
      </div>

      {onOptions && (
        <button
          type="button"
          className="icon-btn icon-btn--small deckcard__options"
          onClick={onOptions}
          aria-label={`Možnosti za ${deck.name}`}
        >
          <MoreVertical size={20} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      <div className="deckcard__footer">
        <div className="deckcard__progress">
          <ProgressBar value={p.percent} />
          <span className="deckcard__fraction">{p.percent} %</span>
        </div>
        {onPractice && (
          <button type="button" className="btn btn--primary btn--sm" onClick={() => onPractice(deck)}>
            <Play size={18} strokeWidth={2} aria-hidden="true" />
            Vadi
          </button>
        )}
      </div>
    </div>
  );
}

