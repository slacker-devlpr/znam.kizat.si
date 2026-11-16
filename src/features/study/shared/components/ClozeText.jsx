import { Markdown } from '../../tutor/components/Markdown.jsx';
import { buildClozeMarkdown } from '../lib/richText.js';

// Skupni prikaz kartice tipa »dopolni«. Odgovor je na sprednji strani skrit,
// na zadnji pa poudarjen; preostanek stavka se izriše kot Markdown z LaTeXom.
export function ClozeText({
  sentence,
  answer,
  reveal = false,
  variant = 'inline',
  blankClassName = 'flashcard-preview__blank',
  answerClassName = 'flashcard-preview__answer',
}) {
  const prepared = buildClozeMarkdown(sentence, answer, reveal);

  return (
    <Markdown
      variant={variant}
      cloze={{ reveal, answer: prepared.answer, blankClassName, answerClassName }}
    >
      {prepared.text}
    </Markdown>
  );
}
