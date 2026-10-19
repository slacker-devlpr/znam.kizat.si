import { useState } from 'react';
import { Field } from './Field.jsx';
import { SheetCloseButton, useSheetClose } from './Sheet.jsx';

export function CardForm({ initialFront = '', initialBack = '', submitLabel, onSubmit, onCancel }) {
  const [front, setFront] = useState(initialFront);
  const [back, setBack] = useState(initialBack);
  const close = useSheetClose();
  const canSave = front.trim() !== '' && back.trim() !== '';

  const submit = (e) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit({ front: front.trim(), back: back.trim() });
    if (close) close();
    else onCancel?.();
  };

  return (
    <form className="cardform" onSubmit={submit}>
      <Field
        id="card-front"
        label="Spredaj"
        value={front}
        onChange={(e) => setFront(e.target.value)}
        placeholder="Vprašanje ali pojem"
        autoFocus
      />
      <Field
        id="card-back"
        label="Zadaj"
        textarea
        value={back}
        onChange={(e) => setBack(e.target.value)}
        placeholder="Odgovor ali razlaga"
      />
      <div className="form-actions">
        <SheetCloseButton className="btn btn--secondary" onClose={onCancel}>
          Prekliči
        </SheetCloseButton>
        <button type="submit" className="btn btn--primary" disabled={!canSave}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
