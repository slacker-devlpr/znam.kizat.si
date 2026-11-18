import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  ChevronDown,
  Clock,
  Play,
  RefreshCw,
  TextCursorInput,
  X,
} from 'lucide-react';
import { Sheet, useSheetClose, SHEET_CLOSE_MS } from '../../shared/components/Sheet.jsx';
import { cardTypeLabel } from '../../decks/components/CardTypeBadge.jsx';
import { cardCountLabel, cardCountWord } from '../../shared/lib/utils.js';
import { playUiSound } from '../../shared/lib/sounds.js';
import { DEFAULT_DECK_COLOR } from '../../../../../shared/deckColors.js';

const LEVELS = [
  { id: 'poor', label: 'Ne znam', Icon: X, match: (score) => score === 0 },
  { id: 'ok', label: 'Delno znam', Icon: RefreshCw, match: (score) => score === 1 },
  { id: 'well', label: 'Obvladam', Icon: Check, match: (score) => score === 2 },
];

const TYPES = [
  { id: 'oneway', Icon: ArrowRight },
  { id: 'twoway', Icon: ArrowRightLeft },
  { id: 'cloze', Icon: TextCursorInput },
];

const cardTypeOf = (card) => card.type || 'oneway';

// Privzeto število kartic v novi vadbi — če komplet nima toliko kartic,
// se ponudi vse razpoložljive.
const DEFAULT_PRACTICE_SIZE = 20;

// Ujema se s trajanjem animacije fade-in/fade-out (glej overlays.css).
const HINT_FADE_MS = 200;

export function PracticeChooser({ deck, onSelect, onClose }) {
  const [selected, setSelected] = useState(() =>
    LEVELS.filter((level) => {
      if (level.id === 'well') {
        return deck.cards.length > 0 && deck.cards.every((card) => level.match(card.score ?? 0));
      }
      return deck.cards.some((card) => level.match(card.score ?? 0));
    }).map((level) => level.id)
  );
  const [selectedTypes, setSelectedTypes] = useState(() => TYPES.map((t) => t.id));
  const [count, setCount] = useState(() =>
    Math.min(DEFAULT_PRACTICE_SIZE, deck.cards.length)
  );
  const contentRef = useRef(null);
  const [showScrollHint, setShowScrollHint] = useState(false);

  // Če vsa vsebina ne pride v ploščo, pokaži namig, da je spodaj še možnosti.
  useEffect(() => {
    const content = contentRef.current;
    const body = content?.closest('.sheet__body');
    if (!body) return undefined;

    const update = () => {
      // Višino merimo na vsebini sami (ne prek scrollHeight), ker prehod med
      // prikazom začasno premakne otroke in s tem poveča drsno območje.
      const contentHeight = content.offsetHeight;
      const hasMore =
        contentHeight > body.clientHeight + 4 &&
        body.scrollTop + body.clientHeight < contentHeight - 4;
      setShowScrollHint(hasMore);
    };

    update();
    const frame = requestAnimationFrame(update);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(body);
    observer?.observe(content);
    body.addEventListener('scroll', update, { passive: true });
    // Prehod med prikazom začasno premakne vsebino navzdol; izmeri še po njem.
    content.addEventListener('animationend', update);
    window.addEventListener('resize', update);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      body.removeEventListener('scroll', update);
      content.removeEventListener('animationend', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const matchingCards = (levels, types) =>
    deck.cards.filter(
      (c) =>
        levels.some((l) => l.match(c.score ?? 0)) &&
        types.includes(cardTypeOf(c))
    );
  const matchedCount = matchingCards(
    LEVELS.filter((level) => selected.includes(level.id)),
    selectedTypes
  ).length;

  const value = matchedCount > 0 ? Math.min(count, matchedCount) : 0;

  const toggle = (id) => {
    const nextSelected = selected.includes(id)
      ? selected.filter((x) => x !== id)
      : [...selected, id];
    const nextMatched = matchingCards(
      LEVELS.filter((level) => nextSelected.includes(level.id)),
      selectedTypes
    ).length;

    setSelected(nextSelected);
    // Če je bil izbran »ves obseg«, ostani pri »vsem obsegu« tudi po spremembi.
    setCount((cur) => (cur === matchedCount ? nextMatched : Math.min(cur, nextMatched)));
  };

  const toggleType = (id) => {
    const nextTypes = selectedTypes.includes(id)
      ? selectedTypes.filter((x) => x !== id)
      : [...selectedTypes, id];
    const nextMatched = matchingCards(
      LEVELS.filter((level) => selected.includes(level.id)),
      nextTypes
    ).length;

    setSelectedTypes(nextTypes);
    setCount((cur) => (cur === matchedCount ? nextMatched : Math.min(cur, nextMatched)));
  };

  const config = { levels: selected, types: selectedTypes, count: value };

  return (
    <Sheet
      title="Kako želiš vaditi?"
      onClose={onClose}
      className="sheet--practice-chooser"
      dataDeckColor={deck.color || DEFAULT_DECK_COLOR}
      footer={
        <div className="chooser-footer">
          <PracticeStartButton
            config={config}
            disabled={matchedCount === 0}
            onSelect={onSelect}
          />
          <ScrollHint visible={showScrollHint} />
        </div>
      }
    >
      <PracticeSettings
        rootRef={contentRef}
        deck={deck}
        selected={selected}
        selectedTypes={selectedTypes}
        count={value}
        matchedCount={matchedCount}
        onToggle={toggle}
        onTypeToggle={toggleType}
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
      className="btn btn--primary btn--full chooser-start"
      disabled={disabled}
      onClick={handleStart}
      aria-label={disabled ? undefined : `Začni vadbo: ${cardCountLabel(config.count)}`}
    >
      <Play size={18} strokeWidth={2.25} aria-hidden="true" />
      <span>{disabled ? 'Ni ustreznih kartic' : 'Začni vadbo'}</span>
      {!disabled && <span className="chooser-start__count">{config.count}</span>}
    </button>
  );
}

// Namig za pomik se prikaže z jasno animacijo in se ob izginotju tudi
// postopoma zabriše, namesto da bi kar izginil.
function ScrollHint({ visible }) {
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (visible) {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setClosing(false);
      setMounted(true);
      return undefined;
    }

    if (!mounted) return undefined;

    setClosing(true);
    timerRef.current = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
      timerRef.current = null;
    }, HINT_FADE_MS);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [visible, mounted]);

  if (!mounted) return null;

  return (
    <span
      className={`chooser-footer__hint${closing ? ' chooser-footer__hint--closing' : ''}`}
      aria-hidden="true"
    >
      <ChevronDown size={14} strokeWidth={2.25} />
      Pomakni se za več možnosti
    </span>
  );
}

function PracticeSettings({
  rootRef,
  deck,
  selected,
  selectedTypes,
  count,
  matchedCount,
  onToggle,
  onTypeToggle,
  onCountChange,
}) {
  const selectedLevels = LEVELS.filter((level) => selected.includes(level.id));

  // Števci so vezani na preostale filtre, da kažejo, koliko kartic bi izbira res prinesla.
  const levelCounts = LEVELS.map((level) => ({
    ...level,
    n: deck.cards.filter(
      (card) => level.match(card.score ?? 0) && selectedTypes.includes(cardTypeOf(card))
    ).length,
  }));

  const typeCounts = TYPES.map((type) => ({
    ...type,
    n: deck.cards.filter(
      (card) =>
        cardTypeOf(card) === type.id &&
        selectedLevels.some((level) => level.match(card.score ?? 0))
    ).length,
  }));

  const mix = levelCounts.filter((level) => selected.includes(level.id) && level.n > 0);
  const allSelected = matchedCount > 0 && count === matchedCount;
  const progress =
    matchedCount === 1 ? 100 : matchedCount > 1 ? ((count - 1) / (matchedCount - 1)) * 100 : 0;
  const minutes = Math.max(1, Math.round(count * 0.25));
  const mixLabel = mix.length
    ? `Sestava: ${mix.map((segment) => `${segment.n} ${segment.label.toLowerCase()}`).join(', ')}.`
    : 'Ni izbranih kartic.';

  return (
    <div className="practice-chooser" ref={rootRef}>
      <div className={`chooser-deck__card${matchedCount === 0 ? ' chooser-deck__card--empty' : ''}`}>
        <div className="chooser-deck__head">
          <span className="chooser-deck__eyebrow" title={deck.name}>
            {deck.name}
          </span>
        </div>

        <p className="chooser-deck__count">
          <span className="chooser-deck__value">{count}</span>
          <span className="chooser-deck__unit">{cardCountWord(count)}</span>
          <button
            type="button"
            className={`chooser-deck__all${allSelected ? ' chooser-deck__all--active' : ''}`}
            onClick={() => onCountChange(matchedCount)}
            disabled={matchedCount === 0}
            aria-label="Izberi vse kartice"
          >
            {allSelected && <Check size={13} strokeWidth={2.5} aria-hidden="true" />}
            Vse
          </button>
        </p>

        <div className="chooser-deck__mix" role="img" aria-label={mixLabel}>
          {mix.map((segment) => (
            <span
              key={segment.id}
              className={`chooser-deck__mix-seg chooser-deck__mix-seg--${segment.id}`}
              style={{ flexGrow: segment.n }}
            />
          ))}
        </div>

        <p className="chooser-deck__meta">
          {matchedCount === 0 ? (
            'Za to kombinacijo ni kartic.'
          ) : (
            <>
              <Clock size={13} strokeWidth={2} aria-hidden="true" />
              <span>≈ {minutes} min</span>
              <span aria-hidden="true">·</span>
              <span>od {matchedCount}</span>
            </>
          )}
        </p>
      </div>

      <section className="chooser-section">
        <h3 className="chooser-section__title">
          <span className="chooser-section__step" aria-hidden="true">1</span>
          Kaj želiš ponoviti?
        </h3>

        <div className="level-tiles" role="group" aria-label="Ocena znanja">
          {levelCounts.map((level) => {
            const { Icon } = level;
            const isSelected = selected.includes(level.id);
            return (
              <button
                key={level.id}
                type="button"
                className={`level-tile level-tile--${level.id}${isSelected ? ' level-tile--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onToggle(level.id)}
              >
                <span className="level-tile__top">
                  <span className="level-tile__icon">
                    <Icon size={16} strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <span className="level-tile__count">{level.n}</span>
                </span>
                <span className="level-tile__name">{level.label}</span>
              </button>
            );
          })}
        </div>

        {selected.length === 0 && (
          <p className="chooser-error" role="status">
            Izberi vsaj eno oceno znanja.
          </p>
        )}
      </section>

      <section className="chooser-section">
        <h3 className="chooser-section__title">
          <span className="chooser-section__step" aria-hidden="true">2</span>
          S katero vrsto kartic želiš vaditi?
        </h3>

        <div className="type-tiles" role="group" aria-label="Vrsta kartic">
          {typeCounts.map(({ id, Icon, n }) => {
            const isSelected = selectedTypes.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={`type-tile${isSelected ? ' type-tile--selected' : ''}`}
                aria-pressed={isSelected}
                onClick={() => onTypeToggle(id)}
              >
                <span className="type-tile__diagram" aria-hidden="true">
                  <span>A</span>
                  <Icon size={16} strokeWidth={2.25} />
                  <span>B</span>
                </span>
                <span className="type-tile__foot">
                  <span className="type-tile__label">{cardTypeLabel(id)}</span>
                  <span className="type-tile__count">{n}</span>
                </span>
              </button>
            );
          })}
        </div>

        {selectedTypes.length === 0 && (
          <p className="chooser-error" role="status">
            Izberi vsaj eno vrsto kartice.
          </p>
        )}
      </section>

      <section className="chooser-section">
        <div className="chooser-section__row">
          <h3 className="chooser-section__title">
            <span className="chooser-section__step" aria-hidden="true">3</span>
            Koliko kartic?
          </h3>
          <span className="chooser-count">
            <strong>{count}</strong> od {matchedCount}
          </span>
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
            aria-label="Število flashcardov v vadbi"
            onChange={(e) => {
              playUiSound('slider');
              onCountChange(Number(e.target.value));
            }}
          />
        </div>
      </section>
    </div>
  );
}
