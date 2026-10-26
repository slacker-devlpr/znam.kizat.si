import { useState } from 'react';
import { Plus, MoreVertical, Pencil, Trash2, ArrowRightLeft, Layers, Search, Play, ChevronLeft, Check, RefreshCw, X } from 'lucide-react';
import { ProgressRing } from '../../practice/components/ProgressRing.jsx';
import { Sheet, SheetAction } from '../../shared/components/Sheet.jsx';
import { Dialog } from '../../shared/components/Dialog.jsx';
import { CardForm } from '../components/CardForm.jsx';
import { AddCardSheet } from '../components/AddCardSheet.jsx';
import { DeckNameSheet } from '../components/DeckNameSheet.jsx';
import { DeckOptionsSheet } from '../components/DeckOptionsSheet.jsx';
import { ShareDeckSheet } from '../components/ShareDeckSheet.jsx';
import { CardTypeBadge } from '../components/CardTypeBadge.jsx';
import { deckProgress } from '../../shared/content.js';
import { cardCountLabel } from '../../shared/lib/utils.js';

const CARD_STATUS = {
  well: { label: 'Obvladam', icon: Check, cls: 'well' },
  ok: { label: 'Delno znam', icon: RefreshCw, cls: 'ok' },
  poor: { label: 'Ne znam', icon: X, cls: 'poor' },
};

function cardStatus(score) {
  if (score === 3) return CARD_STATUS.well;
  if (score === 1 || score === 2) return CARD_STATUS.ok;
  return CARD_STATUS.poor;
}

export function DeckDetailPage({
  deck,
  decks,
  onBack,
  onRenameDeck,
  onDeleteDeck,
  onAddCard,
  onAddCards,
  onEditCard,
  onDeleteCard,
  onMoveCard,
  onPractice,
  onResetProgress,
  onToast,
  onTokensChange,
  tokens,
  nextTopUpHours,
}) {
  const p = deckProgress(deck);

  const [adding, setAdding] = useState(false);
  const [deckOptions, setDeckOptions] = useState(false);
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [resetRequested, setResetRequested] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [cardMenu, setCardMenu] = useState(null);
  const [editing, setEditing] = useState(null);
  const [moving, setMoving] = useState(null);
  const [query, setQuery] = useState('');

  const otherDecks = decks.filter((d) => d.id !== deck.id);

  const q = query.trim().toLowerCase();
  const visibleCards = q
    ? deck.cards.filter(
        (c) => c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q)
      )
    : deck.cards;

  return (
    <div className="page page-deck">
      <section className="deck-hero" aria-label={`Povzetek kompleta ${deck.name}`}>
        <div className="deck-hero__header">
          <div className="deck-hero__heading">
            <button
              type="button"
              className="icon-btn icon-btn--small deck-hero__back"
              onClick={onBack}
              aria-label="Nazaj"
            >
              <ChevronLeft size={28} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div className="deck-hero__title">
              <h1 className="deck-hero__name">{deck.name}</h1>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn deck-hero__options"
            onClick={() => setDeckOptions(true)}
            aria-label="Možnosti kompleta"
          >
            <MoreVertical size={24} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <p className="deck-hero__meta">
          <span>{cardCountLabel(p.total)}</span>
          <span aria-hidden="true">·</span>
          <span>vadil {deck.practised}-krat</span>
        </p>
        <div className="deck-hero__overview">
          <ProgressRing value={p.percent} label="Napredek kompleta" />
          <div className="deck-hero__summary">
            <div className="deck-hero__levels">
              {['well', 'ok', 'poor'].map((key) => {
                const status = CARD_STATUS[key];
                const StatusIcon = status.icon;
                return (
                  <div key={key} className={`deck-level deck-level--${status.cls}`}>
                    <span className="deck-level__icon" aria-hidden="true">
                      <StatusIcon size={15} strokeWidth={2} />
                    </span>
                    <span className="deck-level__label">{status.label}</span>
                    <span className="deck-level__value">{p[key]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="deck-hero__actions">
          <button
            type="button"
            className="btn btn--primary btn--full"
            onClick={() => onPractice(deck)}
          >
            <Play size={20} strokeWidth={2} aria-hidden="true" />
            Začni vadbo
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={() => setAdding(true)}
          >
            <Plus size={20} strokeWidth={2} aria-hidden="true" />
            Dodaj flashcarde
          </button>
        </div>
      </section>

      <section className="cardlist">
        <h2 className="cardlist__heading">Flashcardi</h2>

        {deck.cards.length > 0 && (
          <div className="searchfield">
            <Search className="searchfield__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
            <input
              type="search"
              className="searchfield__input"
              placeholder="Išči flashcarde"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Išči flashcarde"
            />
          </div>
        )}

        {deck.cards.length === 0 ? (
          <div className="empty">
            <p className="empty__text">Ta komplet je še prazen. Dodaj prvi flashcard.</p>
          </div>
        ) : visibleCards.length === 0 ? (
          <div className="empty">
            <p className="empty__text">Ni zadetkov za »{query}«.</p>
          </div>
        ) : (
          <ul className="cardlist__items">
            {visibleCards.map((card) => {
              const status = cardStatus(card.score);
              const StatusIcon = status.icon;
              return (
                <li key={card.id} className="flashcard">
                  <span className="flashcard__indicators">
                    <CardTypeBadge type={card.type} className="flashcard__type" />
                    <span
                      className={`flashcard__status flashcard__status--${status.cls}`}
                      role="img"
                      aria-label={status.label}
                      title={status.label}
                    >
                      <StatusIcon size={14} strokeWidth={2} aria-hidden="true" />
                    </span>
                  </span>
                  <div className="flashcard__text">
                    <p className="flashcard__front">{card.front}</p>
                    <p className="flashcard__back">{card.back}</p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn--small flashcard__options"
                    onClick={() => setCardMenu(card)}
                    aria-label="Možnosti flashcarda"
                  >
                    <MoreVertical size={20} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {adding && (
        <AddCardSheet
          onClose={() => setAdding(false)}
          onAddCard={(card) => {
            onAddCard(card);
            onToast('Flashcard dodan.');
          }}
          onAddCards={(cards) => {
            onAddCards(cards);
            onToast(`${cards.length} flashcardov dodanih.`);
          }}
          onTokensChange={onTokensChange}
          tokens={tokens}
          nextTopUpHours={nextTopUpHours}
        />
      )}

      {deckOptions && (
        <DeckOptionsSheet
          deck={deck}
          onRename={() => setRenaming(true)}
          onDelete={() => setDeleteRequested(true)}
          onShare={() => setSharing(true)}
          onReset={() => setResetRequested(true)}
          onClose={() => {
            if (deleteRequested) {
              setDeleteRequested(false);
              setDeckOptions(false);
              setConfirmDelete(true);
            } else if (resetRequested) {
              setResetRequested(false);
              setDeckOptions(false);
              setConfirmReset(true);
            } else {
              setDeckOptions(false);
            }
          }}
        />
      )}

      {confirmReset && (
        <Dialog
          title="Ponastavi napredek?"
          description="Napredek vseh flashcardov bo ponastavljen na »Ne znam«."
          confirmLabel="Ponastavi"
          cancelLabel="Prekliči"
          danger
          onConfirm={() => {
            setConfirmReset(false);
            onResetProgress(deck.id);
            onToast('Napredek ponastavljen.');
          }}
          onCancel={() => setConfirmReset(false)}
        />
      )}

      {confirmDelete && (
        <Dialog
          title="Izbriši komplet?"
          description={`Komplet »${deck.name}« in vsi flashcardi v njem bodo trajno izbrisani.`}
          confirmLabel="Izbriši"
          cancelLabel="Prekliči"
          danger
          onConfirm={() => {
            setConfirmDelete(false);
            onDeleteDeck(deck.id);
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {sharing && (
        <ShareDeckSheet
          deck={deck}
          onToast={onToast}
          onClose={() => setSharing(false)}
        />
      )}

      {renaming && (
        <DeckNameSheet
          title="Preimenuj komplet"
          initialValue={deck.name}
          submitLabel="Shrani"
          onSubmit={(name) => {
            onRenameDeck(deck.id, name);
            onToast('Komplet preimenovan.');
          }}
          onClose={() => setRenaming(false)}
        />
      )}

      {cardMenu && (
        <Sheet title={cardMenu.front} onClose={() => setCardMenu(null)}>
          <div className="optionsmenu">
            <SheetAction
              className="optionsmenu__item"
              onAction={() => setEditing(cardMenu)}
            >
              <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Uredi</span>
            </SheetAction>
            {otherDecks.length > 0 && (
              <SheetAction
                className="optionsmenu__item"
                onAction={() => setMoving(cardMenu)}
              >
                <ArrowRightLeft size={24} strokeWidth={1.75} aria-hidden="true" />
                <span>Premakni v drug komplet</span>
              </SheetAction>
            )}
            <SheetAction
              className="optionsmenu__item optionsmenu__item--danger"
              onAction={() => onDeleteCard(cardMenu.id)}
            >
              <Trash2 size={24} strokeWidth={1.75} aria-hidden="true" />
              <span>Izbriši flashcard</span>
            </SheetAction>
          </div>
        </Sheet>
      )}

      {editing && (
        <Sheet title="Uredi flashcard" onClose={() => setEditing(null)}>
          <CardForm
            initialFront={editing.front}
            initialBack={editing.back}
            initialType={editing.type || 'oneway'}
            submitLabel="Shrani"
            onSubmit={(patch) => {
              onEditCard(editing.id, patch);
              onToast('Flashcard shranjen.');
            }}
            onCancel={() => setEditing(null)}
          />
        </Sheet>
      )}

      {moving && (
        <Sheet title="Premakni flashcard" onClose={() => setMoving(null)}>
          <div className="optionsmenu">
            {otherDecks.map((d) => (
              <SheetAction
                key={d.id}
                className="optionsmenu__item"
                onAction={() => {
                  onMoveCard(moving.id, d.id);
                  onToast(`Flashcard premaknjen v komplet ${d.name}.`);
                }}
              >
                <Layers size={24} strokeWidth={1.75} aria-hidden="true" />
                <span>{d.name}</span>
              </SheetAction>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
