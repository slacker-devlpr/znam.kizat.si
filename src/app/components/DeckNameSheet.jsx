import { useState } from 'react';
import { Sheet, SheetCloseButton } from './Sheet.jsx';
import { Field } from './Field.jsx';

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
      <form
        className="namesheet"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSubmit(name.trim());
        }}
      >
        <Field
          id="deck-name"
          label={label}
          value={name}
          onChange={(e) => setName(e.target.value)}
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
    </Sheet>
  );
}
