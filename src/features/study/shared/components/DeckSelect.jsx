import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Layers } from 'lucide-react';
import { cardCountLabel } from '../lib/utils.js';
import { playUiSound } from '../lib/sounds.js';

// Izbirnik kompleta v videzu vnosnega polja. Seznam se odpre v toku plošče,
// zato ga rob drsnega območja ne more odrezati. Podpira tipkovnico (puščice,
// Home/End, Enter/Space, Escape) in zapiranje s klikom izven seznama.
export function DeckSelect({
  id,
  label,
  decks = [],
  value = '',
  onChange,
  placeholder = 'Izberi komplet',
  emptyText = 'Nimaš še nobenega kompleta',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const optionsRef = useRef([]);
  const baseId = useId();
  const triggerId = id || `${baseId}-trigger`;
  const labelId = `${baseId}-label`;
  const valueId = `${baseId}-value`;
  const listId = `${baseId}-list`;
  const selected = decks.find((deck) => deck.id === value) || null;
  const disabled = decks.length === 0;

  const focusOption = (index) => {
    const count = decks.length;
    if (count === 0) return;
    const next = ((index % count) + count) % count;
    optionsRef.current[next]?.focus();
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const index = Math.max(0, decks.findIndex((deck) => deck.id === value));
    const node = optionsRef.current[index];
    node?.focus({ preventScroll: true });
    node?.scrollIntoView({ block: 'nearest' });
  }, [open, decks, value]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const select = (deck) => {
    playUiSound('select');
    onChange(deck.id);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  };

  const onOptionKeyDown = (event, index) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOption(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusOption(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusOption(decks.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(decks[index]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  const onTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="field">
      <span className="field__label" id={labelId}>
        {label}
      </span>
      <div className="deckselect" ref={rootRef}>
        <button
          ref={triggerRef}
          id={triggerId}
          type="button"
          className={`deckselect__trigger${selected ? '' : ' deckselect__trigger--empty'}`}
          data-deck-color={selected?.color || undefined}
          title={selected ? selected.name : undefined}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-labelledby={`${labelId} ${valueId}`}
          disabled={disabled}
          onClick={() => setOpen((isOpen) => !isOpen)}
          onKeyDown={onTriggerKeyDown}
        >
          <span className="deckselect__icon" aria-hidden="true">
            <Layers size={18} strokeWidth={1.75} />
          </span>
          <span
            id={valueId}
            className={`deckselect__value${selected ? '' : ' deckselect__value--empty'}`}
          >
            {selected ? selected.name : disabled ? emptyText : placeholder}
          </span>
          <ChevronDown
            className="deckselect__chevron"
            size={18}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>

        {open && !disabled && (
          <ul
            id={listId}
            className="deckselect__panel"
            role="listbox"
            aria-labelledby={labelId}
          >
            {decks.map((deck, index) => {
              const isSelected = deck.id === value;
              return (
                <li
                  key={deck.id}
                  ref={(node) => {
                    optionsRef.current[index] = node;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  className={`deckselect__option${
                    isSelected ? ' deckselect__option--selected' : ''
                  }`}
                  data-deck-color={deck.color || undefined}
                  title={deck.name}
                  onClick={() => select(deck)}
                  onKeyDown={(event) => onOptionKeyDown(event, index)}
                >
                  <span className="deckselect__icon" aria-hidden="true">
                    <Layers size={18} strokeWidth={1.75} />
                  </span>
                  <span className="deckselect__option-name">{deck.name}</span>
                  <span className="deckselect__option-meta">
                    {cardCountLabel(Array.isArray(deck.cards) ? deck.cards.length : 0)}
                  </span>
                  {isSelected && (
                    <Check
                      className="deckselect__check"
                      size={18}
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
