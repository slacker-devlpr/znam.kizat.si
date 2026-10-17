import { useState } from 'react';
import { Sheet } from './Sheet.jsx';
import { api } from '../lib/api.js';

// Vnos e-poštnega naslova sošolca in pošiljanje povabila za deljenje kompleta.
export function ShareDeckSheet({ deck, onClose, onToast }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Vnesi e-poštni naslov sošolca.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await api('POST', '/shares', { deckId: deck.id, email: trimmed });
      onToast?.(
        data.already
          ? 'Povabilo za ta komplet je bilo že poslano.'
          : 'Povabilo poslano.'
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Pošiljanje ni uspelo.');
      setBusy(false);
    }
  };

  return (
    <Sheet title="Deli z sošolci" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p className="auth-card__desc">
          Vnesi e-poštni naslov sošolca. Ko bo povabilo sprejel, se bo komplet dodal v
          njegov račun.
        </p>
        <div className="field">
          <label className="field__label" htmlFor="share-email">
            E-poštni naslov
          </label>
          <input
            id="share-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field__input"
            placeholder="ime.priimek@primer.si"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
        </div>
        {error && <p className="auth-card__error">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Pošiljam …' : 'Pošlji povabilo'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
