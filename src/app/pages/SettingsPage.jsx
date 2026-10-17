import { useState } from 'react';
import { KeyRound, LogOut, Trash2 } from 'lucide-react';
import { Sheet, SheetCloseButton } from '../components/Sheet.jsx';
import { Field } from '../components/Field.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { api } from '../lib/api.js';
import {
  TOKEN_CAP,
  TOKEN_START,
  TOKEN_DAILY,
  TUTOR_COST,
  EXTRACT_COST,
} from '../content.js';

function hoursLabel(n) {
  if (typeof n !== 'number' || n <= 0) return 'čez manj kot 1 uro';
  const d = n % 100;
  if (d === 1) return 'čez 1 uro';
  if (d === 2) return `čez ${n} uri`;
  if (d === 3 || d === 4) return `čez ${n} ure`;
  return `čez ${n} ur`;
}

export function SettingsPage({ email, tokens, nextTopUpHours, theme, onToggleTheme, onToast, onSignOut }) {
  const [pwOpen, setPwOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canSave = current.trim() !== '' && next.trim() !== '' && next === repeat && !pwSaving;

  const closePw = () => {
    setPwOpen(false);
    setCurrent('');
    setNext('');
    setRepeat('');
    setPwError('');
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (next.length < 8) {
      setPwError('Novo geslo mora imeti vsaj 8 znakov.');
      return;
    }
    if (next !== repeat) {
      setPwError('Gesli se ne ujemata.');
      return;
    }
    setPwSaving(true);
    try {
      await api('POST', '/auth/change-password', {
        currentPassword: current,
        newPassword: next,
      });
      closePw();
      onToast('Geslo spremenjeno.');
    } catch (err) {
      setPwError(err.message || 'Gesla ni bilo mogoče spremeniti.');
    } finally {
      setPwSaving(false);
    }
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await api('POST', '/auth/delete');
      setDeleteOpen(false);
      onSignOut();
    } catch (err) {
      setDeleting(false);
      onToast(err.message || 'Računa ni bilo mogoče izbrisati.');
    }
  };

  return (
    <div className="page page-settings">
      <section className="settings-section">
        <h2 className="settings-section__title">Videz</h2>
        <div className="settings-card">
          <div className="settings-row">
            <span className="settings-row__title">Temni način</span>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              className={`switch${theme === 'dark' ? ' switch--on' : ''}`}
              onClick={onToggleTheme}
              aria-label="Temni način"
            >
              <span className="switch__thumb" />
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__title">Račun</h2>
        <div className="settings-card">
          <div className="settings-row">
            <span className="settings-row__title">E-pošta</span>
            <span className="settings-row__value">{email}</span>
          </div>
          <button type="button" className="settings-row settings-row--action" onClick={() => setPwOpen(true)}>
            <span className="settings-row__title">Spremeni geslo</span>
            <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" className="settings-row__icon" />
          </button>
          <button type="button" className="settings-row settings-row--action" onClick={onSignOut}>
            <span className="settings-row__title">Odjava</span>
            <LogOut size={20} strokeWidth={1.75} aria-hidden="true" className="settings-row__icon" />
          </button>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__title">AI krediti</h2>
        <div className="settings-card">
          <div className="settings-row">
            <span className="settings-row__title">Na voljo</span>
            <span className="settings-row__value">
              {tokens} od {TOKEN_CAP}
            </span>
          </div>
          <div className="settings-row">
            <span className="settings-row__title">Naslednjih +6 kreditov</span>
            <span className="settings-row__value">{hoursLabel(nextTopUpHours)}</span>
          </div>
        </div>
        <div className="settings-note">
          <p>
            Vsak nov račun dobi {TOKEN_START} kreditov. Vsak dan prejmeš {TOKEN_DAILY}{' '}
            kreditov, skupaj pa jih imaš lahko največ {TOKEN_CAP}.
          </p>
          <p>
            Sporočilo tutorju porabi {TUTOR_COST} kredit, pretvorba slike v flashcarde pa{' '}
            {EXTRACT_COST} kredita.
          </p>
        </div>
      </section>

      <section className="settings-section">
        <h2 className="settings-section__title">Nevarno območje</h2>
        <button type="button" className="btn btn--danger btn--full" onClick={() => setDeleteOpen(true)}>
          <Trash2 size={20} strokeWidth={2} aria-hidden="true" />
          Izbriši račun
        </button>
      </section>

      {pwOpen && (
        <Sheet title="Spremeni geslo" onClose={closePw}>
          <form className="pwsheet" onSubmit={submitPassword}>
            <Field
              id="pw-current"
              label="Trenutno geslo"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoFocus
            />
            <Field
              id="pw-new"
              label="Novo geslo"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <Field
              id="pw-repeat"
              label="Ponovi novo geslo"
              type="password"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
            {pwError && <p className="pwsheet__error">{pwError}</p>}
            <div className="form-actions">
              <SheetCloseButton className="btn btn--secondary" onClose={closePw}>
                Prekliči
              </SheetCloseButton>
              <button type="submit" className="btn btn--primary" disabled={!canSave}>
                {pwSaving ? 'Shranjujem …' : 'Shrani'}
              </button>
            </div>
          </form>
        </Sheet>
      )}

      {deleteOpen && (
        <Dialog
          title="Izbriši račun?"
          description="To bo trajno izbrisalo tvoj račun. Pozor: s tem e-poštnim naslovom ne boš mogel več ustvariti novega računa."
          confirmLabel={deleting ? 'Brišem …' : 'Izbriši račun'}
          cancelLabel="Prekliči"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleteOpen(false)}
        />
      )}
    </div>
  );
}
