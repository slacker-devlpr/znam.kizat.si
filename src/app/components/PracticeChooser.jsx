import { useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import { Sheet, useSheetClose, SHEET_CLOSE_MS } from './Sheet.jsx';
import { cardCountLabel } from '../lib/utils.js';

const LEVELS = [
  { id: 'poor', label: 'Ne znam', icon: X, match: (score) => score === 0 },
  { id: 'ok', label: 'Delno znam', icon: RefreshCw, match: (score) => score === 1 || score === 2 },
  { id: 'well', label: 'Obvladam', icon: Check, match: (score) => score === 3 },
];

export function PracticeChooser({ deck, onSelect, onClose }) {
  const [selected, setSelected] = useState(() => LEVELS.map((l) => l.id));
  const [count, setCount] = useState(deck.cards.length);

  const matchedCount = deck.cards.filter((c) =>
    LEVELS.some((l) => selected.includes(l.id) && l.match(c.score ?? 0))
  ).length;

  const value = matchedCount > 0 ? Math.min(count, matchedCount) : 0;

  const toggle = (id) => {
    const nextSelected = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : [...selected, id];
    const nextMatched = deck.cards.filter((c) =>
      LEVELS.some((l) => nextSelected.includes(l.id) && l.match(c.score ?? 0))
    ).length;

    setSelected(nextSelected);
    // Če je bil izbran »ves obseg«, ostani pri »vsem obsegu« tudi po spremembi.
    setCount((cur) => (cur === matchedCount ? nextMatched : Math.min(cur, nextMatched)));
  };

  const config = { levels: selected, count: value };

  return (
    <Sheet
      title="Kako želiš vaditi?"
      onClose={onClose}
      footer={
        <PracticeStartButton
          config={config}
          disabled={matchedCount === 0}
          onSelect={onSelect}
        />
      }
    >
      <PracticeSettings
        deck={deck}
        selected={selected}
        count={value}
        matchedCount={matchedCount}
        onToggle={toggle}
        onCountChange={setCount}
      />
    </Sheet>
  );
}

function PracticeStartButton({ config, disabled, onSelect }) {
  const close = useSheetClose();

  const handleStart = () => {
    if (close) {
      close();
      window.setTimeout(() => onSelect(config), SHEET_CLOSE_MS);
    } else {
      onSelect(config);
    }
  };

  return (
    <button
      type="button"
      className="btn btn--primary btn--full"
      disabled={disabled}
      onClick={handleStart}
    >
      Začni vadbo
    </button>
  );
}

function PracticeSettings({ deck, selected, count, matchedCount, onToggle, onCountChange }) {
  const levelCounts = LEVELS.map((level) => ({
    ...level,
    n: deck.cards.filter((c) => level.match(c.score ?? 0)).length,
  }));

  const progress = matchedCount > 1 ? ((count - 1) / (matchedCount - 1)) * 100 : 0;

  return (
    <div className="practice-chooser">
      <div className="practice-chooser__group">
        <p className="practice-chooser__label">Težavnost</p>
        <p className="practice-chooser__hint">Izberi, katere flashcarde želiš vaditi.</p>

        <div className="level-chips" role="group" aria-label="Težavnost flashcardov">
          {levelCounts.map((level) => {
            const Icon = level.icon;
            const isSelected = selected.includes(level.id);
            return (
              <button
                key={level.id}
                type="button"
                className={`level-chip level-chip--${level.id}${isSelected ? ' level-chip--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onToggle(level.id)}
              >
                <span className="level-chip__icon">
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="level-chip__name">{level.label}</span>
                <span className="level-chip__count">{cardCountLabel(level.n)}</span>
                <span className="level-chip__check" aria-hidden="true">
                  {isSelected && <Check size={18} strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>

        {matchedCount === 0 && (
          <p className="practice-chooser__error">
            {selected.length === 0
              ? 'Izberi vsaj eno težavnost.'
              : 'Izbrane težavnosti nimajo flashcardov.'}
          </p>
        )}
      </div>

      <div className="practice-chooser__group">
        <div className="practice-chooser__count-row">
          <label className="practice-chooser__label" htmlFor="practice-count">
            Število flashcardov
          </label>
          <span className="practice-chooser__count">{cardCountLabel(count)}</span>
        </div>

        <div
          className={`practice-range-wrap${matchedCount === 0 ? ' practice-range-wrap--disabled' : ''}`}
          style={{ '--progress': `${progress}%` }}
        >
          <div className="practice-range-track" aria-hidden="true" />
          <input
            id="practice-count"
            type="range"
            className="practice-range"
            min={matchedCount > 0 ? 1 : 0}
            max={matchedCount}
            step={1}
            value={count}
            disabled={matchedCount === 0}
            onChange={(e) => onCountChange(Number(e.target.value))}
          />
        </div>

        <div className="practice-chooser__range-labels" aria-hidden="true">
          <span>1</span>
          <span>{matchedCount > 0 ? cardCountLabel(matchedCount) : '0 flashcardov'}</span>
        </div>
      </div>
    </div>
  );
}
