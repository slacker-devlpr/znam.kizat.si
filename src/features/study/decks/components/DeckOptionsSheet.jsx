import { Pencil, Trash2, Share2, RotateCcw } from 'lucide-react';
import { Sheet, SheetAction } from '../../shared/components/Sheet.jsx';

export function DeckOptionsSheet({ deck, onRename, onDelete, onShare, onReset, onClose }) {
  return (
    <Sheet title={deck.name} onClose={onClose}>
      <div className="optionsmenu">
        <SheetAction
          className="optionsmenu__item"
          onAction={onShare}
        >
          <Share2 size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Deli z sošolci</span>
        </SheetAction>
        <SheetAction
          className="optionsmenu__item"
          onAction={onRename}
        >
          <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Preimenuj</span>
        </SheetAction>
        <SheetAction
          className="optionsmenu__item"
          onAction={onReset}
        >
          <RotateCcw size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Ponastavi napredek</span>
        </SheetAction>
        <SheetAction
          className="optionsmenu__item optionsmenu__item--danger"
          onAction={onDelete}
        >
          <Trash2 size={24} strokeWidth={1.75} aria-hidden="true" />
          <span>Izbriši komplet</span>
        </SheetAction>
      </div>
    </Sheet>
  );
}
