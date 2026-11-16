import { useState } from 'react';
import { Sheet } from '../../shared/components/Sheet.jsx';
import { playUiSound } from '../../shared/lib/sounds.js';
import { Markdown } from '../../tutor/components/Markdown.jsx';
import { ClozeText } from '../../shared/components/ClozeText.jsx';
import { cardTypeLabel } from './CardTypeBadge.jsx';

// Plošča s predogledom posameznega flashcarda. Kartico ob dotiku obrnemo.
export function FlashcardPreviewSheet({ card, onClose, dataDeckColor }) {
  const [flipped, setFlipped] = useState(false);
  const isCloze = card.type === 'cloze';

  const flip = () => {
    playUiSound('flip');
    setFlipped((value) => !value);
  };

  return (
    <Sheet title="Predogled flashcarda" onClose={onClose} dataDeckColor={dataDeckColor}>
      <div className="flashcard-preview">
        <p className="flashcard-preview__type">{cardTypeLabel(card.type)}</p>
        <div className="flashcard-preview__stage">
          <div
            className={`card3d${flipped ? ' card3d--flipped' : ''}`}
            role="button"
            tabIndex={0}
            onClick={flip}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                flip();
              }
            }}
            aria-label={flipped ? 'Pokaži sprednjo stran' : 'Pokaži zadnjo stran'}
          >
            <div className="card3d__inner">
              <div className="card3d__face card3d__face--front">
                <span className="card3d__eyebrow">
                  {isCloze ? 'Dopolni manjkajoči del' : 'Sprednja stran'}
                </span>
                <div className="card3d__text">
                  {isCloze ? (
                    <ClozeText variant="card" sentence={card.front} answer={card.back} />
                  ) : (
                    <Markdown variant="card">{card.front}</Markdown>
                  )}
                </div>
              </div>
              <div className="card3d__face card3d__face--back">
                <span className="card3d__eyebrow">
                  {isCloze ? 'Pravilen odgovor' : 'Zadnja stran'}
                </span>
                <div className="card3d__text">
                  {isCloze ? (
                    <ClozeText variant="card" sentence={card.front} answer={card.back} reveal />
                  ) : (
                    <Markdown variant="card">{card.back}</Markdown>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <p className="flashcard-preview__hint">Dotakni se kartice, da jo obrneš.</p>
      </div>
    </Sheet>
  );
}
