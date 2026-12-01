import { useEffect, useState } from 'react';

// Trajanje izhodne animacije (ujemati se mora s CSS).
const EXIT_MS = 320;

// Namesto surovega toka razmišljanja modela pokažemo kratke, razumljive namige:
// prvi se pojavi takoj ob pošiljanju, naslednji, ko prispejo prvi razmisleki.
const HINTS = {
  reading: 'Prebiram tvoje vprašanje',
  image: 'Pregledujem priloženo sliko',
  thinking: 'Iščem najboljšo razlago',
  deckAction: 'Pripravljam predlog kartic',
  search: 'Iščem in preverjam spletne vire',
};

// Vrstica stanja pod avatarjem — brez kartice, da se ujema z ostalimi
// sporočili v pogovoru. Animacije nosita avatar (glej .msg__avatar--thinking)
// in kratka vrstica z namigom.
export function TutorThinking({ active, hasReasoning, hasImage, hasDeckAction, hasSearch }) {
  const [visible, setVisible] = useState(active);
  const [leaving, setLeaving] = useState(false);

  // Ob začetku odgovora se vrstica najprej zmehča, šele nato se odstrani —
  // tako se besedilo prikaže brez nenadnega preskoka.
  useEffect(() => {
    if (active) {
      setVisible(true);
      setLeaving(false);
      return undefined;
    }
    if (!visible) return undefined;
    setLeaving(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
      setLeaving(false);
    }, EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [active, visible]);

  if (!visible) return null;

  const hintKey = hasSearch
    ? 'search'
    : hasDeckAction
    ? 'deckAction'
    : hasReasoning
      ? 'thinking'
      : hasImage
        ? 'image'
        : 'reading';

  return (
    <div className={`thinking${leaving ? ' thinking--leaving' : ''}`} role="status">
      <div className="thinking__inner">
        <p className="thinking__title">
          Tutor razmišlja
          <span className="thinking__dots" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </p>
        <p className="thinking__hint" key={hintKey}>
          {HINTS[hintKey]}
        </p>
      </div>
    </div>
  );
}
