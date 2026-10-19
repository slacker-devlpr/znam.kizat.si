import { useState } from 'react';
import { Plus, Layers } from 'lucide-react';
import { DeckCard } from '../components/DeckCard.jsx';
import { DeckNameSheet } from '../components/DeckNameSheet.jsx';
import { DeckOptionsSheet } from '../components/DeckOptionsSheet.jsx';
import { ShareDeckSheet } from '../components/ShareDeckSheet.jsx';

export function DecksPage({ decks, onOpenDeck, onCreateDeck, onRenameDeck, onDeleteDeck, onPractice, onToast }) {
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [options, setOptions] = useState(null);
  const [sharing, setSharing] = useState(null);

  return (
    <div className="page page-decks">
      <div className="page-head">
        <h1 className="page-title">Tvoji Kompleti</h1>
        <button type="button" className="btn btn--secondary" onClick={() => setCreating(true)}>
          <Plus size={20} strokeWidth={2} aria-hidden="true" />
          Nov komplet
        </button>
      </div>

      {decks.length === 0 ? (
        <div className="empty">
          <Layers size={40} strokeWidth={1.75} aria-hidden="true" className="empty__icon" />
          <p className="empty__text">Nimaš še nobenega kompleta. Ustvari prvega.</p>
        </div>
      ) : (
        <ul className="decklist">
          {decks.map((deck) => (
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
            onCreateDeck(name);
            setCreating(false);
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
          onSubmit={(name) => {
            onRenameDeck(renaming.id, name);
            setRenaming(null);
            onToast('Komplet preimenovan.');
          }}
          onClose={() => setRenaming(null)}
        />
      )}

      {options && (
        <DeckOptionsSheet
          deck={options}
          onRename={() => setRenaming(options)}
          onDelete={() => {
            onDeleteDeck(options.id);
            setOptions(null);
          }}
          onShare={() => setSharing(options)}
          onClose={() => setOptions(null)}
        />
      )}

      {sharing && (
        <ShareDeckSheet
          deck={sharing}
          onToast={onToast}
          onClose={() => setSharing(null)}
        />
      )}
    </div>
  );
}
