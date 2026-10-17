import { Pencil, Trash2, Share2 } from 'lucide-react';
import { Sheet } from './Sheet.jsx';

export function DeckOptionsSheet({ deck, onRename, onDelete, onShare, onClose }) {
  return (
    <Sheet title={deck.name} onClose={onClose}>
      <div className="optionsmenu">
        <button
          type="button"
          className="optionsmenu__item"
          onClick={() => {
            onClose();
            onShare();
          }}
        >
          <Share2 size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Deli z sošolci</span>
        </button>
        <button
          type="button"
          className="optionsmenu__item"
          onClick={() => {
            onClose();
            onRename();
          }}
        >
          <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Preimenuj</span>
        </button>
        <button
          type="button"
          className="optionsmenu__item optionsmenu__item--danger"
          onClick={() => {
            onClose();
            onDelete();
          }}
        >
          <Trash2 size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Izbriši komplet</span>
        </button>
      </div>
    </Sheet>
  );
}
