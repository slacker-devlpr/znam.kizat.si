import { useState } from 'react';
import { Layers, Sparkles } from 'lucide-react';
import { Sheet } from '../../shared/components/Sheet.jsx';
import { DeckSelect } from '../../shared/components/DeckSelect.jsx';
import { makeId } from '../../shared/lib/utils.js';
import { CardReviewList, CardReviewSheets } from '../../decks/components/CardReview.jsx';
import { DEFAULT_DECK_COLOR } from '../../../../../shared/deckColors.js';

// Predlog tutorja se odpre kot plošča od spodaj in uporabi enak pregled kartic
// kot dodajanje flashcardov: izbira, predogled in urejanje pred potrditvijo.
export function TutorDeckActionSheet({ message, decks, error, busy = false, onConfirm, onCancel }) {
  const action = message.deckAction;
  const [cards, setCards] = useState(() =>
    action.cards.map((card) => ({ ...card, id: makeId('p') }))
  );
  const [selected, setSelected] = useState(() => cards.map((card) => card.id));
  const [deckId, setDeckId] = useState('');
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null);
  const isCreate = action.type === 'create_deck';
  const targetDeck = decks.find((deck) => deck.id === deckId);
  const chosen = cards.filter((card) => selected.includes(card.id));
  const hasTarget = isCreate || Boolean(targetDeck);
  const canConfirm = hasTarget && chosen.length > 0 && !busy;
  const deckColor = isCreate ? undefined : targetDeck?.color || DEFAULT_DECK_COLOR;

  const cancel = () => onCancel(message);

  const toggle = (id) =>
    setSelected((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]
    );

  const changeCard = (id, patch) =>
    setCards((list) =>
      list.map((card) => (card.id === id ? { ...card, ...patch } : card))
    );

  // Predlog je treba potrditi ali zavrniti; klik na ozadje in Escape ostaneta
  // onemogočena, vlečenje navzdol pa ploščo zapre (enako kot »Zavrni predlog«).
  return (
    <>
      <Sheet
        title="Predlog tutorja"
        onClose={cancel}
        dismissable={false}
        dragToClose
        closeOnBackdrop={false}
        dataDeckColor={deckColor}
        footer={
          <div className="form-actions">
            {/* Navadna gumba (ne SheetAction), ker SheetAction ploščo samodejno
                zapre in bi zaprtje sprožilo onClose (= zavrnitev predloga)
                hkrati s potrditvijo. Ploščo zapre šele sprememba stanja
                sporočila po uspešni odločitvi. */}
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={cancel}
            >
              Zavrni predlog
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!canConfirm}
              onClick={() =>
                onConfirm(
                  message,
                  deckId,
                  chosen.map(({ front, back, type }) => ({ front, back, type }))
                )
              }
            >
              {busy ? 'Uveljavljam …' : isCreate ? 'Ustvari komplet' : `Dodaj ${chosen.length}`}
            </button>
          </div>
        }
      >
        <p className="review__hint">
          Odkljukaj kartice, ki jih ne želiš, in jih po potrebi uredi. Spremembe se
          uveljavijo šele, ko predlog potrdiš.
        </p>

        {isCreate ? (
          <div className="tutor-deck-action__target">
            <span className="tutor-deck-action__target-icon" aria-hidden="true">
              <Layers size={22} strokeWidth={1.75} />
            </span>
            <span className="tutor-deck-action__target-text">
              <small>Nov komplet</small>
              <strong>{action.name}</strong>
            </span>
          </div>
        ) : (
          <DeckSelect
            id="tutor-deck-action-target"
            label="Dodaj kartice v"
            decks={decks}
            value={deckId}
            onChange={setDeckId}
          />
        )}

        <p className="tutor-deck-action__count" role="status" aria-live="polite">
          <Sparkles size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>
            Izbranih: <strong>{chosen.length}</strong> od {cards.length}
          </span>
        </p>

        <CardReviewList
          cards={cards}
          selected={selected}
          onToggle={toggle}
          onPreview={setPreview}
          onEdit={setEditing}
        />

        {error && (
          <p className="tutor-deck-action__error" role="alert">
            {error}
          </p>
        )}
      </Sheet>

      <CardReviewSheets
        preview={preview}
        editing={editing}
        onClosePreview={() => setPreview(null)}
        onCloseEdit={() => setEditing(null)}
        onChangeCard={changeCard}
        dataDeckColor={deckColor}
      />
    </>
  );
}
