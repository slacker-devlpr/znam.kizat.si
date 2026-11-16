import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Sparkles, Check, Pencil, ScanLine } from 'lucide-react';
import { Sheet, SheetAction, SHEET_CLOSE_MS } from '../../shared/components/Sheet.jsx';
import { CardForm } from './CardForm.jsx';
import { makeId, hoursLabel } from '../../shared/lib/utils.js';
import { playUiSound } from '../../shared/lib/sounds.js';
import { EXTRACT_COST } from '../../shared/content.js';
import { extractCardsFromFile } from '../lib/extract.js';
import { CardTypeBadge, cardTypeLabel } from './CardTypeBadge.jsx';
import {
  FLASHCARD_SOURCE_ACCEPT,
  isSupportedFlashcardSource,
  MAX_FLASHCARD_SOURCE_BYTES,
  MAX_FLASHCARD_SOURCE_SIZE_MB,
} from '../../../../../shared/flashcardSources.js';

const titles = {
  choose: 'Dodaj flashcard',
  manual: 'Nov flashcard',
  source: 'Poslikaj ali naloži',
  scanning: 'Pripravljanje flashcardov',
  review: 'Preveri flashcarde',
};

const SCAN_LABELS = [
  'Prebiram zapiske',
  'Prepoznavam ključne informacije',
  'Izbiram pomembne pojme',
  'Oblikujem vprašanja',
  'Pripravljam odgovore',
  'Ustvarjam flashcarde',
  'Skoraj končano',
];

function ReviewFront({ card }) {
  if (card.type !== 'cloze') return card.front;
  const index = card.front.indexOf(card.back);
  if (index === -1) return card.front;

  return (
    <>
      {card.front.slice(0, index)}
      <span className="review__blank" aria-label="skriti odgovor">
        {'\u00a0\u00a0\u00a0\u00a0\u00a0'}
      </span>
      {card.front.slice(index + card.back.length)}
    </>
  );
}

function PreviewCloze({ sentence, answer, reveal = false }) {
  const index = sentence.indexOf(answer);
  if (index === -1) return sentence;

  return (
    <>
      {sentence.slice(0, index)}
      {reveal ? (
        <mark className="flashcard-preview__answer">{answer}</mark>
      ) : (
        <span className="flashcard-preview__blank" aria-label="skriti odgovor">
          {answer.replace(/[^\s]/g, '\u00a0')}
        </span>
      )}
      {sentence.slice(index + answer.length)}
    </>
  );
}

export function AddCardSheet({ color, onClose, onAddCard, onAddCards, onTokensChange, tokens, nextTopUpHours }) {
  const [step, setStep] = useState('choose');
  const stepRef = useRef(step);
  stepRef.current = step;
  const [cards, setCards] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [outgoing, setOutgoing] = useState(null);
  const [scanIndex, setScanIndex] = useState(0);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const timerRef = useRef(null);

  const fileRef = useRef(null);
  const cameraRef = useRef(null);

  const outOfTokens = (tokens ?? 0) <= 0;
  const insufficientTokens = (tokens ?? 0) < EXTRACT_COST;
  const creditNote = outOfTokens
    ? `Zmanjkalo ti je kreditov. +6 kreditov dobiš ${hoursLabel(nextTopUpHours)}.`
    : `Za ustvarjanje flashcardov potrebuješ ${EXTRACT_COST} kredita, na voljo pa imaš samo ${tokens} kredit.`;

  const goTo = (next) => {
    if (next === stepRef.current) return;
    const current = stepRef.current;
    stepRef.current = next;
    setOutgoing(current);
    setStep(next);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setOutgoing(null), SHEET_CLOSE_MS);
  };

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  useEffect(() => {
    if (step !== 'scanning') return;
    setScanIndex(0);
  }, [step]);

  useEffect(() => {
    if (step !== 'scanning' || scanIndex >= SCAN_LABELS.length - 1) return;
    const id = window.setTimeout(() => setScanIndex((i) => i + 1), 2500);
    return () => window.clearTimeout(id);
  }, [step, scanIndex]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isSupportedFlashcardSource(file.name)) {
      setError('Izberi PDF, Word, PowerPoint ali slikovno datoteko.');
      goTo('source');
      return;
    }
    if (file.size > MAX_FLASHCARD_SOURCE_BYTES) {
      setError(`Datoteka je prevelika. Največja dovoljena velikost je ${MAX_FLASHCARD_SOURCE_SIZE_MB} MB.`);
      goTo('source');
      return;
    }
    setError('');
    goTo('scanning');
    try {
      const { cards: extracted, tokens } = await extractCardsFromFile(file);
      if (typeof tokens === 'number') onTokensChange?.(tokens);
      if (extracted.length === 0) {
        setError('V datoteki ni bilo prepoznane snovi za flashcarde. Poskusi z drugo datoteko.');
        goTo('source');
        return;
      }
      const withIds = extracted.map((c) => ({ id: makeId('c'), ...c }));
      setCards(withIds);
      setSelected(withIds.map((c) => c.id));
      goTo('review');
    } catch (err) {
      setError(err.message || 'Branja zapiskov ni uspelo. Poskusi znova.');
      goTo('source');
    }
  };

  const toggle = (id) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const chosen = cards.filter((c) => selected.includes(c.id));

  const renderBody = (s) => {
    if (s === 'choose') {
      return (
        <div className="addchoose">
          <button type="button" className="addchoose__option" onClick={() => goTo('manual')}>
            <span className="addchoose__icon">
              <Pencil size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <strong>Napiši ročno</strong>
              <small>Dodaj flashcard po enega.</small>
            </span>
          </button>
          <button
            type="button"
            className="addchoose__option"
            onClick={() => goTo('source')}
            disabled={insufficientTokens}
          >
            <span className="addchoose__icon">
              <ScanLine size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <strong>Poslikaj ali naloži</strong>
              <small>Znam prebere zapiske in predlaga flashcarde.</small>
            </span>
          </button>
          {insufficientTokens && (
            <p className="credit-note">
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{creditNote}</span>
            </p>
          )}
        </div>
      );
    }
    if (s === 'manual') {
      return (
        <CardForm
          submitLabel="Dodaj flashcard"
          onSubmit={(card) => {
            onAddCard(card);
          }}
          onCancel={onClose}
        />
      );
    }
    if (s === 'source') {
      return (
        <div className="addsource">
          <button
            type="button"
            className="addsource__option"
            onClick={() => cameraRef.current?.click()}
            disabled={insufficientTokens}
          >
            <Camera size={28} strokeWidth={1.75} aria-hidden="true" />
            <span>Poslikaj zapiske</span>
          </button>
          <button
            type="button"
            className="addsource__option"
            onClick={() => fileRef.current?.click()}
            disabled={insufficientTokens}
          >
            <Upload size={28} strokeWidth={1.75} aria-hidden="true" />
            <span>Naloži datoteko</span>
          </button>
          <p className="addsource__hint">
            PDF, Word, PowerPoint ali PNG, JPEG, WebP, GIF, BMP in TIFF. Največ{' '}
            {MAX_FLASHCARD_SOURCE_SIZE_MB} MB.
          </p>
          {insufficientTokens && (
            <p className="credit-note">
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{creditNote}</span>
            </p>
          )}
          {error && <p className="addsource__error">{error}</p>}
        </div>
      );
    }
    if (s === 'scanning') {
      return (
        <div className="scanning" role="status">
          <div className="scanning__visual" aria-hidden="true">
            <div className="scanning__page">
              <span className="scanning__line" />
              <span className="scanning__line" />
              <span className="scanning__line" />
              <span className="scanning__line" />
              <span className="scanning__beam" />
            </div>
            <span className="scanning__spark scanning__spark--1">
              <Sparkles size={18} strokeWidth={1.75} />
            </span>
            <span className="scanning__spark scanning__spark--2">
              <Sparkles size={14} strokeWidth={1.75} />
            </span>
            <span className="scanning__spark scanning__spark--3">
              <Sparkles size={16} strokeWidth={1.75} />
            </span>
            <span className="scanning__spark scanning__spark--4">
              <Sparkles size={12} strokeWidth={1.75} />
            </span>
          </div>
          <p>
            {SCAN_LABELS[scanIndex]}
            <span className="scanning__dots" aria-hidden="true">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          </p>
        </div>
      );
    }
    if (s === 'review') {
      return (
        <div className="review">
          <p className="review__hint">Preveri in uredi flashcarde preden se dodajo v tvoj komplet.</p>
          <ul className="review__list">
            {cards.map((c) => {
              const on = selected.includes(c.id);
              return (
                <li key={c.id} className={`review__item${on ? ' review__item--on' : ''}`}>
                  <button
                    type="button"
                    className={`review__toggle${on ? ' review__toggle--on' : ''}`}
                    onClick={() => toggle(c.id)}
                    aria-pressed={on}
                    aria-label={on ? 'Odstrani flashcard' : 'Obdrži flashcard'}
                  >
                    {on && <Check size={18} strokeWidth={2} aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    className="review__text"
                    onClick={() => {
                      setPreviewFlipped(false);
                      setPreview(c);
                    }}
                    aria-label={`Predogled flashcarda: ${c.front}`}
                  >
                    <span className="review__title">
                      <CardTypeBadge type={c.type} />
                      <span className="review__type-label">{cardTypeLabel(c.type)}</span>
                    </span>
                    <span className="review__front"><ReviewFront card={c} /></span>
                    <span className="review__back">{c.back}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--small review__edit"
                    onClick={() => setEditing(c)}
                    aria-label="Uredi flashcard"
                  >
                    <Pencil size={18} strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }
    return null;
  };

  const renderFooter = (s) => {
    if (s !== 'review') return null;
    return (
      <div className="form-actions">
        <button type="button" className="btn btn--secondary" onClick={() => goTo('source')}>
          Nazaj
        </button>
        <SheetAction
          className="btn btn--primary"
          disabled={chosen.length === 0}
          onAction={() => {
            onAddCards(chosen.map(({ front, back, type }) => ({ front, back, type })));
          }}
        >
          Dodaj {chosen.length}
        </SheetAction>
      </div>
    );
  };

  return (
    <>
      {outgoing && (
        <Sheet
          key={`out-${outgoing}`}
          title={titles[outgoing]}
          onClose={() => {}}
          dismissable={false}
          leaving
          dataDeckColor={color}
        >
          {renderBody(outgoing)}
        </Sheet>
      )}
      <Sheet
        key={`step-${step}`}
        title={titles[step]}
        onClose={onClose}
        dismissable={step !== 'scanning'}
        closeOnBackdrop={step !== 'review'}
        footer={renderFooter(step)}
        dataDeckColor={color}
      >
        {renderBody(step)}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={onFile}
        />
        <input ref={fileRef} type="file" accept={FLASHCARD_SOURCE_ACCEPT} hidden onChange={onFile} />
      </Sheet>
      {editing && (
        <Sheet title="Uredi flashcard" onClose={() => setEditing(null)} dataDeckColor={color}>
          <CardForm
            initialFront={editing.front}
            initialBack={editing.back}
            initialType={editing.type || 'oneway'}
            submitLabel="Shrani"
            onSubmit={(patch) => {
              setCards((list) => list.map((c) => (c.id === editing.id ? { ...c, ...patch } : c)));
            }}
            onCancel={() => setEditing(null)}
          />
        </Sheet>
      )}
      {preview && (
        <Sheet title="Predogled flashcarda" onClose={() => setPreview(null)} dataDeckColor={color}>
          <div className="flashcard-preview">
            <p className="flashcard-preview__type">{cardTypeLabel(preview.type)}</p>
            <div className="flashcard-preview__stage">
              <button
                type="button"
                className={`card3d${previewFlipped ? ' card3d--flipped' : ''}`}
                onClick={() => {
                  playUiSound('flip');
                  setPreviewFlipped((f) => !f);
                }}
                aria-label={previewFlipped ? 'Pokaži sprednjo stran' : 'Pokaži zadnjo stran'}
              >
                <span className="card3d__inner">
                  <span className="card3d__face card3d__face--front">
                    <span className="card3d__eyebrow">
                      {preview.type === 'cloze' ? 'Dopolni manjkajoči del' : 'Sprednja stran'}
                    </span>
                    <span className="card3d__text">
                      {preview.type === 'cloze' ? (
                        <PreviewCloze sentence={preview.front} answer={preview.back} />
                      ) : (
                        preview.front
                      )}
                    </span>
                  </span>
                  <span className="card3d__face card3d__face--back">
                    <span className="card3d__eyebrow">
                      {preview.type === 'cloze' ? 'Pravilen odgovor' : 'Zadnja stran'}
                    </span>
                    <span className="card3d__text">
                      {preview.type === 'cloze' ? (
                        <PreviewCloze sentence={preview.front} answer={preview.back} reveal />
                      ) : (
                        preview.back
                      )}
                    </span>
                  </span>
                </span>
              </button>
            </div>
            <p className="flashcard-preview__hint">Dotakni se kartice, da jo obrneš.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
