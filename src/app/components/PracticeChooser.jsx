import { Target, Layers, Check, X } from 'lucide-react';
import { Sheet, useSheetClose, SHEET_CLOSE_MS } from './Sheet.jsx';
import { cardCountLabel } from '../lib/utils.js';

export function PracticeChooser({ deck, onSelect, onClose }) {
  const count = (filter) => {
    if (filter === 'weak') return deck.cards.filter((c) => c.score < 3).length;
    if (filter === 'known') return deck.cards.filter((c) => c.score >= 1).length;
    if (filter === 'unknown') return deck.cards.filter((c) => c.score === 0).length;
    return deck.cards.length;
  };

  const options = [
    { filter: 'weak', icon: Target, label: 'Ne znam in delno znam', desc: 'Najprej utrdi, kar še ne obvladaš.' },
    { filter: 'all', icon: Layers, label: 'Cel komplet', desc: 'Vse kartice.' },
    { filter: 'known', icon: Check, label: 'Obvladam in delno znam', desc: 'Ponovi, kar že znaš.' },
    { filter: 'unknown', icon: X, label: 'Samo ne znam', desc: 'Najtežje kartice.' },
  ];

  return (
    <Sheet title="Kako želiš vaditi?" onClose={onClose}>
      <PracticeOptions options={options} count={count} onSelect={onSelect} />
    </Sheet>
  );
}

function PracticeOptions({ options, count, onSelect }) {
  const close = useSheetClose();

  const handleSelect = (filter) => {
    if (close) {
      close();
      window.setTimeout(() => onSelect(filter), SHEET_CLOSE_MS);
    } else {
      onSelect(filter);
    }
  };

  return (
    <div className="practice-options">
      {options.map((opt) => {
        const Icon = opt.icon;
        const n = count(opt.filter);
        return (
          <button
            key={opt.filter}
            type="button"
            className="practice-option"
            disabled={n === 0}
            onClick={() => handleSelect(opt.filter)}
          >
            <span className="practice-option__icon">
              <Icon size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <strong>{opt.label}</strong>
              <small>
                {cardCountLabel(n)} · {opt.desc}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
