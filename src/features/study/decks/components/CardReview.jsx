import { Check, Pencil } from 'lucide-react';
import { Sheet } from '../../shared/components/Sheet.jsx';
import { CardForm } from './CardForm.jsx';
import { CardTypeBadge, cardTypeLabel } from './CardTypeBadge.jsx';
import { Markdown } from '../../tutor/components/Markdown.jsx';
import { ClozeText } from '../../shared/components/ClozeText.jsx';
import { FlashcardPreviewSheet } from './FlashcardPreviewSheet.jsx';

// Seznam flashcardov za pregled: izbira (kljukica), predogled (dotik besedila)
// in urejanje (svinčnik). Uporablja ga dodajanje flashcardov in tutorski predlog.
export function CardReviewList({
  cards,
  selected,
  onToggle,
  onPreview,
  onEdit,
  label = 'Predlagane kartice',
}) {
  return (
    <ul className="review__list" aria-label={label}>
      {cards.map((card) => {
        const on = selected.includes(card.id);
        return (
          <li key={card.id} className={`review__item${on ? ' review__item--on' : ''}`}>
            <button
              type="button"
              className={`review__toggle${on ? ' review__toggle--on' : ''}`}
              onClick={() => onToggle(card.id)}
              aria-pressed={on}
              aria-label={on ? 'Odstrani flashcard' : 'Obdrži flashcard'}
            >
              {on && <Check size={18} strokeWidth={2} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="review__text"
              onClick={() => onPreview(card)}
              aria-label={`Predogled flashcarda: ${card.front}`}
            >
              <span className="review__title">
                <CardTypeBadge type={card.type} />
                <span className="review__type-label">{cardTypeLabel(card.type)}</span>
              </span>
              <span className="review__front">
                {card.type === 'cloze' ? (
                  <ClozeText
                    sentence={card.front}
                    answer={card.back}
                    blankClassName="review__blank"
                  />
                ) : (
                  <Markdown variant="inline">{card.front}</Markdown>
                )}
              </span>
              <span className="review__back">
                <Markdown variant="inline">{card.back}</Markdown>
              </span>
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--small review__edit"
              onClick={() => onEdit(card)}
              aria-label="Uredi flashcard"
            >
              <Pencil size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// Plošči za predogled in urejanje izbranega flashcarda. Izrisati ju je treba
// kot brata glavne plošče (ne znotraj nje), da se prekrivka pravilno postavi.
export function CardReviewSheets({
  preview,
  editing,
  onClosePreview,
  onCloseEdit,
  onChangeCard,
  dataDeckColor,
}) {
  return (
    <>
      {editing && (
        <Sheet title="Uredi flashcard" onClose={onCloseEdit} dataDeckColor={dataDeckColor}>
          <CardForm
            initialFront={editing.front}
            initialBack={editing.back}
            initialType={editing.type || 'oneway'}
            submitLabel="Shrani"
            onSubmit={(patch) => onChangeCard(editing.id, patch)}
            onCancel={onCloseEdit}
          />
        </Sheet>
      )}
      {preview && (
        <FlashcardPreviewSheet
          card={preview}
          onClose={onClosePreview}
          dataDeckColor={dataDeckColor}
        />
      )}
    </>
  );
}
