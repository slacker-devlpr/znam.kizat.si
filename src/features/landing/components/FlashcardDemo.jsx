import { useRef, useState } from 'react';
import { content } from '../content.js';

// Obrnljiva kartica, ki na namizju sledi miški (3D nagib).
export function FlashcardDemo() {
  const [flipped, setFlipped] = useState(false);
  const cardRef = useRef(null);

  const resetTilt = () => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }
  };

  const onPointerMove = (e) => {
    const el = cardRef.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--ry', `${(px * 14).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${(py * -12).toFixed(2)}deg`);
  };

  return (
    <div className="demo" onPointerMove={onPointerMove} onPointerLeave={resetTilt}>
      <span className="demo__sphere demo__sphere--a" aria-hidden="true" />
      <span className="demo__sphere demo__sphere--b" aria-hidden="true" />
      <span className="demo__cube" aria-hidden="true">
        <span className="demo__cube-face demo__cube-face--front" />
        <span className="demo__cube-face demo__cube-face--back" />
        <span className="demo__cube-face demo__cube-face--right" />
        <span className="demo__cube-face demo__cube-face--left" />
        <span className="demo__cube-face demo__cube-face--top" />
        <span className="demo__cube-face demo__cube-face--bottom" />
      </span>

      <span className="demo__deck demo__deck--a" aria-hidden="true" />
      <span className="demo__deck demo__deck--b" aria-hidden="true" />

      <button
        type="button"
        className={`demo-card${flipped ? ' is-flipped' : ''}`}
        data-sound="flip"
        ref={cardRef}
        onClick={() => setFlipped((f) => !f)}
        aria-pressed={flipped}
        aria-label={flipped ? content.demo.hintBack : content.demo.hintFlip}
      >
        <span className="demo-card__inner">
          <span className="demo-card__face demo-card__face--front">
            <span className="demo-card__tag">{content.demo.labelQuestion}</span>
            <span className="demo-card__text">{content.demo.question}</span>
            <span className="demo-card__hint">{content.demo.hintFlip}</span>
          </span>
          <span className="demo-card__face demo-card__face--back">
            <span className="demo-card__tag demo-card__tag--answer">
              {content.demo.labelAnswer}
            </span>
            <span className="demo-card__answer">{content.demo.answer}</span>
            <span className="demo-card__hint">{content.demo.hintBack}</span>
          </span>
        </span>
      </button>
    </div>
  );
}
