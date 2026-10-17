// Obvestilo, da uporabnikova šola še ni podprta.
// Prikaže se po zaprtju registracije, ko e-poštni naslov ni iz dovoljene šole.
import { X } from 'lucide-react';

export function SchoolNotice({ onClose }) {
  return (
    <div className="auth-overlay" onClick={onClose}>
      <div
        className="auth-card"
        role="dialog"
        aria-modal="true"
        aria-label="Tvoje šole še ni v Znam"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="auth-card__close"
          onClick={onClose}
          aria-label="Zapri"
        >
          <X size={24} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <h2 className="auth-card__title">Tvoje šole še ni v Znam</h2>

        <p className="auth-card__desc">
          Znam je trenutno na voljo le za nekatere šole, tvoje pa še ni na seznamu.
          Zato se s tem e-poštnim naslovom ne moreš registrirati.
        </p>

        <p className="auth-card__desc">
          Lahko nam pišeš na{' '}
          <a
            href="mailto:info@kizat.si"
            style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'none' }}
          >
            info@kizat.si
          </a>{' '}
            pogledali bomo, kaj lahko naredimo.
        </p>

        <div className="form-actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            V redu
          </button>
        </div>
      </div>
    </div>
  );
}
