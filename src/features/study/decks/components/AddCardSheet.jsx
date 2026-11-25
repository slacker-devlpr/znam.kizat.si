import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, Sparkles, Pencil, ScanLine } from 'lucide-react';
import { Sheet, SheetAction, SHEET_CLOSE_MS } from '../../shared/components/Sheet.jsx';
import { CardForm } from './CardForm.jsx';
import { makeId, hoursLabel } from '../../shared/lib/utils.js';
import { EXTRACT_COST } from '../../shared/content.js';
import { extractCardsFromFile } from '../lib/extract.js';
import { CardReviewList, CardReviewSheets } from './CardReview.jsx';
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

const SCAN_ORBITS = [
  { size: 18, duration: '6.2s', begin: -0.4, path: 'M -6.05 62 C -4.97 70.85 3.15 80.56 12.83 87.55 C 22.51 94.55 37.86 103.41 52 103.99 C 66.14 104.57 88.01 98.02 97.68 91.03 C 107.36 84.03 111.14 72.01 110.05 62 C 108.97 51.99 100.85 37.32 91.17 30.99 C 81.49 24.65 66.14 23.41 52 23.99 C 37.86 24.57 15.99 28.12 6.32 34.46 C -3.36 40.79 -7.14 53.15 -6.05 62' },
  { size: 14, duration: '7.8s', begin: -2.6, path: 'M -1.27 57 C -1.65 68.36 0.97 81.77 9.84 89.85 C 18.72 97.93 38.33 106.01 52 105.49 C 65.67 104.97 82.99 94.8 91.87 86.72 C 100.75 78.64 104.89 67.32 105.27 57 C 105.65 46.68 103.03 32.05 94.16 24.79 C 85.28 17.54 65.67 14.01 52 13.49 C 38.33 12.97 21.01 14.41 12.13 21.66 C 3.25 28.91 -0.89 45.64 -1.27 57' },
  { size: 16, duration: '5.4s', begin: -1.4, path: 'M -4.79 66 C -5.97 74.43 -1.3 87.71 8.16 92.86 C 17.63 98 38.56 97.32 52 96.9 C 65.44 96.48 79.31 95.48 88.77 90.33 C 98.24 85.18 107.61 73.59 108.79 66 C 109.97 58.41 105.3 50.96 95.84 44.77 C 86.37 38.59 65.44 29.32 52 28.9 C 38.56 28.48 24.69 36.07 15.23 42.25 C 5.76 48.43 -3.61 57.57 -4.79 66' },
  { size: 12, duration: '9.4s', begin: -4.6, path: 'M -21.75 62 C -21.35 72.74 -7.17 85.32 5.12 93.67 C 17.41 102.01 35.97 111.26 52 112.08 C 68.03 112.89 88.99 106.9 101.29 98.55 C 113.58 90.21 126.15 74.36 125.75 62 C 125.35 49.64 111.17 32.36 98.88 24.37 C 86.59 16.39 68.03 13.26 52 14.08 C 35.97 14.89 15.01 21.27 2.71 29.26 C -9.58 37.24 -22.15 51.26 -21.75 62' },
];

function ScanningSpark({ size, duration, begin, path, index }) {
  const motionRef = useRef(null);

  useEffect(() => {
    // SVG's default timeline starts at page load, not when this sheet opens.
    motionRef.current.beginElementAt(begin);
  }, [begin]);

  return (
    <span
      className={`scanning__spark scanning__spark--${index + 1}`}
      style={{ '--orbit-path': `path('${path}')` }}
    >
      <Sparkles className="scanning__spark-icon" size={size} strokeWidth={1.75} />
      <svg className="scanning__orbit" width="104" height="124">
        <g>
          <animateMotion ref={motionRef} path={path} dur={duration} begin="indefinite" repeatCount="indefinite" />
          <Sparkles className="scanning__spark-icon" size={size} x={-size / 2} y={-size / 2} strokeWidth={1.75} />
        </g>
      </svg>
    </span>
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
      // Strežnik kredite porabi pred pretvorbo; ob napaki vrne novo stanje.
      if (typeof err.tokens === 'number') onTokensChange?.(err.tokens);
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
            {SCAN_ORBITS.map((orbit, index) => (
              <ScanningSpark {...orbit} index={index} key={orbit.duration} />
            ))}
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
          <CardReviewList
            cards={cards}
            selected={selected}
            onToggle={toggle}
            onPreview={setPreview}
            onEdit={setEditing}
          />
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
        dismissable={step !== 'scanning' && !preview && !editing}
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
      <CardReviewSheets
        preview={preview}
        editing={editing}
        onClosePreview={() => setPreview(null)}
        onCloseEdit={() => setEditing(null)}
        onChangeCard={(id, patch) =>
          setCards((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)))
        }
        dataDeckColor={color}
      />
    </>
  );
}
