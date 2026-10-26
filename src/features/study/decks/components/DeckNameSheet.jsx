import { useState } from 'react';
import { Sheet, SheetCloseButton, useSheetClose } from '../../shared/components/Sheet.jsx';
import { Field } from '../../shared/components/Field.jsx';

export function DeckNameSheet({
  title,
  label = 'Ime kompleta',
  initialValue = '',
  submitLabel,
  onSubmit,
  onClose,
}) {
  const [name, setName] = useState(initialValue);
  const canSave = name.trim() !== '';

  return (
    <Sheet title={title} onClose={onClose}>
      <DeckNameForm
        label={label}
        name={name}
        onNameChange={setName}
        canSave={canSave}
        submitLabel={submitLabel}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Sheet>
  );
}

function DeckNameForm({ label, name, onNameChange, canSave, submitLabel, onSubmit, onClose }) {
  const close = useSheetClose();

  const submit = (e) => {
    e.preventDefault();
    if (!canSave) return;
    onSubmit(name.trim());
    if (close) close();
    else onClose();
  };

  return (
    <form className="namesheet" onSubmit={submit}>
      <Field
        id="deck-name"
        label={label}
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        placeholder="Npr. Biologija"
        autoFocus
      />
      <div className="form-actions">
        <SheetCloseButton className="btn btn--secondary" onClose={onClose}>
          Prekliči
        </SheetCloseButton>
        <button type="submit" className="btn btn--primary" disabled={!canSave}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
