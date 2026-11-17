import { useEffect, useRef, useState } from 'react';
import { Plus, Layers } from 'lucide-react';
import { DeckCard } from '../components/DeckCard.jsx';
import { DeckNameSheet } from '../components/DeckNameSheet.jsx';
import { DeckOptionsSheet } from '../components/DeckOptionsSheet.jsx';
import { Dialog } from '../../shared/components/Dialog.jsx';
import { ShareDeckSheet } from '../components/ShareDeckSheet.jsx';
import { MAX_DECKS_PER_USER } from '../../../../../shared/deckLimits.js';

export function DecksPage({ decks, sharingDeck, onOpenDeck, onCreateDeck, onRenameDeck, onSetDeckColor, onDeleteDeck, onPractice, onResetProgress, onToast, onSignOut }) {
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [options, setOptions] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [confirmReset, setConfirmReset] = useState(null);
  const [deleteRequested, setDeleteRequested] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const atDeckLimit = decks.length >= MAX_DECKS_PER_USER;
  const scrollAfterCreateRef = useRef(false);
  const sortedDecks = [...decks].sort(
    (a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)
  );

  useEffect(() => {
    if (creating || !scrollAfterCreateRef.current) return;
    scrollAfterCreateRef.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [creating]);

  return (
    <div className="page page-decks">
      <div className="page-head">
        <h1 className="page-title">Tvoji Kompleti</h1>
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setCreating(true)}
          disabled={atDeckLimit}
        >
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          Nov komplet
        </button>
      </div>
      {atDeckLimit && (
        <p className="deck-limit-note" role="status">
          Dosegel si omejitev {MAX_DECKS_PER_USER} kompletov. Izbriši komplet, da ustvariš novega.
        </p>
      )}

      {decks.length === 0 && !sharingDeck ? (
        <div className="empty">
          <Layers size={40} strokeWidth={1.75} aria-hidden="true" className="empty__icon" />
          <p className="empty__text">Nimaš še nobenega kompleta. Ustvari prvega.</p>
        </div>
      ) : (
        <ul className="decklist">
          {sharingDeck && (
            <li
              key={`sharing-${sharingDeck.requestId}`}
              role="status"
              aria-label={`Nalagam komplet ${sharingDeck.name}`}
            >
              <DeckCard
                deck={{ name: sharingDeck.name, cards: [], color: null }}
                skeleton
              />
            </li>
          )}
          {sortedDecks.map((deck) => (
            <li key={deck.id}>
              <DeckCard
                deck={deck}
                onClick={() => onOpenDeck(deck.id)}
                onOptions={() => setOptions(deck)}
                onPractice={onPractice}
              />
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <DeckNameSheet
          title="Nov komplet"
          submitLabel="Ustvari"
          onSubmit={(name) => {
            scrollAfterCreateRef.current = true;
            onCreateDeck(name);
            onToast('Komplet ustvarjen.');
          }}
          onClose={() => setCreating(false)}
        />
      )}

      {renaming && (
        <DeckNameSheet
          title="Preimenuj komplet"
          initialValue={renaming.name}
          submitLabel="Shrani"
          color={renaming.color}
          onSubmit={(name) => {
            onRenameDeck(renaming.id, name);
            onToast('Komplet preimenovan.');
          }}
          onClose={() => setRenaming(null)}
        />
      )}

      {options && (
        <DeckOptionsSheet
          deck={options}
          onRename={() => setRenaming(options)}
          onChangeColor={(color) => {
            onSetDeckColor(options.id, color);
            setOptions((prev) => (prev ? { ...prev, color } : prev));
          }}
          onDelete={() => setDeleteRequested(true)}
          onShare={() => setSharing(options)}
          onReset={() => setResetRequested(true)}
          onToast={onToast}
          onClose={() => {
            if (deleteRequested) {
              setDeleteRequested(false);
              setConfirmDelete(options);
            } else if (resetRequested) {
              setResetRequested(false);
              setConfirmReset(options);
            }
            setOptions(null);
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
            const deckId = confirmReset.id;
            setConfirmReset(null);
            onResetProgress(deckId);
            onToast('Napredek ponastavljen.');
          }}
          onCancel={() => setConfirmReset(null)}
        />
      )}

      {confirmDelete && (
        <Dialog
          title="Izbriši komplet?"
          description={`Komplet »${confirmDelete.name}« in vsi flashcardi v njem bodo trajno izbrisani.`}
          confirmLabel="Izbriši"
          cancelLabel="Prekliči"
          danger
          onConfirm={() => {
            const deckId = confirmDelete.id;
            setConfirmDelete(null);
            onDeleteDeck(deckId);
          }}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      {sharing && (
        <ShareDeckSheet
          deck={sharing}
          onToast={onToast}
          onClose={() => setSharing(null)}
          onSignOut={onSignOut}
        />
      )}
    </div>
  );
}
