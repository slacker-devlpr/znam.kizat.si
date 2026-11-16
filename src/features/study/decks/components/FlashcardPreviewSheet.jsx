import { useState } from 'react';
import { Sheet } from '../../shared/components/Sheet.jsx';
import { playUiSound } from '../../shared/lib/sounds.js';
import { normalizeCloze } from '../../../../../shared/cloze.js';
import { cardTypeLabel } from './CardTypeBadge.jsx';

// Besedilo kartice tipa »dopolni«: odgovor je na sprednji strani skrit,
// na zadnji pa poudarjen. Uporablja se tudi v seznamu predlaganih kartic.
export function ClozeText({
  sentence,
  answer,
  reveal = false,
  blankClassName = 'flashcard-preview__blank',
}) {
  const { front, back } = normalizeCloze(sentence, answer);
  if (!front || !back) return front;
  const index = front.indexOf(back);
  // Če odgovora ni v stavku, oznak vrzeli vseeno ne kažemo.
  if (index === -1) return front.replace(/\{\{([^{}]*)\}\}/g, '$1');

  return (
    <>
      {front.slice(0, index)}
      {reveal ? (
        <mark className="flashcard-preview__answer">{back}</mark>
      ) : (
        <span className={blankClassName} aria-label="skriti odgovor">
          {back.replace(/[^\s]/g, '\u00a0')}
        </span>
      )}
      {front.slice(index + back.length)}
    </>
  );
}

// Plošča s predogledom posameznega flashcarda. Kartico ob dotiku obrnemo.
export function FlashcardPreviewSheet({ card, onClose, dataDeckColor }) {
  const [flipped, setFlipped] = useState(false);
  const isCloze = card.type === 'cloze';

  return (
    <Sheet title="Predogled flashcarda" onClose={onClose} dataDeckColor={dataDeckColor}>
      <div className="flashcard-preview">
        <p className="flashcard-preview__type">{cardTypeLabel(card.type)}</p>
        <div className="flashcard-preview__stage">
          <button
            type="button"
            className={`card3d${flipped ? ' card3d--flipped' : ''}`}
            onClick={() => {
              playUiSound('flip');
              setFlipped((value) => !value);
            }}
            aria-label={flipped ? 'Pokaži sprednjo stran' : 'Pokaži zadnjo stran'}
          >
            <span className="card3d__inner">
              <span className="card3d__face card3d__face--front">
                <span className="card3d__eyebrow">
                  {isCloze ? 'Dopolni manjkajoči del' : 'Sprednja stran'}
                </span>
                <span className="card3d__text">
                  {isCloze ? (
                    <ClozeText sentence={card.front} answer={card.back} />
                  ) : (
                    card.front
                  )}
                </span>
              </span>
              <span className="card3d__face card3d__face--back">
                <span className="card3d__eyebrow">
                  {isCloze ? 'Pravilen odgovor' : 'Zadnja stran'}
                </span>
                <span className="card3d__text">
                  {isCloze ? (
                    <ClozeText sentence={card.front} answer={card.back} reveal />
                  ) : (
                    card.back
                  )}
                </span>
              </span>
            </span>
          </button>
        </div>
        <p className="flashcard-preview__hint">Dotakni se kartice, da jo obrneš.</p>
      </div>
    </Sheet>
  );
}
