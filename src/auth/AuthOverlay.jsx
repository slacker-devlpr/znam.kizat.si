import { useEffect, useRef, useState } from 'react';
import { X, Eye, EyeOff, ChevronLeft } from 'lucide-react';

// Omejitve ponovnega pošiljanja kode (usklajeno s strežnikom).
const RESEND_COOLDOWN_SEC = 20;
const MAX_RESENDS = 2;
const CLOSE_MS = 200; // trajanje animacije zapiranja

// Pošlje JSON na API in vrne telo; ob napaki vrže Error z uporabniku prijaznim sporočilom.
async function post(path, body) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'include',
  });
  if (!res.ok) {
    let message = 'Prišlo je do napake. Poskusi znova.';
    let code = null;
    try {
      const data = await res.json();
      if (data && data.error) message = data.error;
      if (data && data.code) code = data.code;
    } catch {
      /* telo ni JSON */
    }
    const err = new Error(message);
    err.code = code;
    throw err;
  }
  return res.json();
}

function PasswordInput({ id, label, value, onChange, autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="auth-password">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          className="field__input"
          value={value}
          onChange={onChange}
          autoComplete="off"
          autoFocus={autoFocus}
        />
        <button
          type="button"
          className="auth-password__toggle"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Skrij geslo' : 'Pokaži geslo'}
        >
          {show ? (
            <EyeOff size={20} strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Eye size={20} strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

export function AuthOverlay({ mode, resetToken, onClose, onAuth, onSchoolNotAllowed }) {
  const isRegister = mode === 'register';
  const isReset = mode === 'reset';

  const [step, setStep] = useState(isReset ? 'reset' : isRegister ? 'email' : 'login');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendCount, setResendCount] = useState(0);
  const [registrationToken, setRegistrationToken] = useState('');
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const resetError = () => setError('');

  // Odštevalnik 20 s za ponovno pošiljanje kode.
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // Zapiranje z animacijo (X, klik zunaj, Escape, uspešna prijava/registracija).
  const requestClose = (afterClose) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    timeoutRef.current = window.setTimeout(() => {
      if (afterClose) afterClose();
      else onCloseRef.current();
    }, CLOSE_MS);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
    // requestClose uporablja samo reference — varno ujeti prvo vrednost.
  }, []);

  const requestCode = (targetEmail) => post('/auth/register', { email: targetEmail });

  const submitEmail = async (e) => {
    e.preventDefault();
    resetError();
    if (!email.trim()) {
      setError('Vnesi svoj e-poštni naslov.');
      return;
    }
    setBusy(true);
    try {
      await requestCode(email.trim());
      setSentTo(email.trim());
      setResendCount(0);
      setResendCooldown(RESEND_COOLDOWN_SEC);
      setStep('code');
    } catch (err) {
      if (err.code === 'school_not_allowed') {
        requestClose(() => onSchoolNotAllowed?.());
        return;
      }
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e) => {
    e.preventDefault();
    resetError();
    if (code.trim().length !== 6) {
      setError('Vnesi 6-mestno kodo.');
      return;
    }
    setBusy(true);
    try {
      const result = await post('/auth/verify', { email: sentTo || email.trim(), code: code.trim() });
      setRegistrationToken(result.registrationToken);
      setStep('password');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    resetError();
    if (password.length < 8) {
      setError('Geslo mora imeti vsaj 8 znakov.');
      return;
    }
    if (password !== repeat) {
      setError('Gesli se ne ujemata.');
      return;
    }
    setBusy(true);
    try {
      const result = await post('/auth/complete', {
        registrationToken,
        password,
      });
      requestClose(() => onAuth(result));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitLogin = async (e) => {
    e.preventDefault();
    resetError();
    if (!email.trim() || !password) {
      setError('Vnesi e-poštni naslov in geslo.');
      return;
    }
    setBusy(true);
    try {
      const result = await post('/auth/login', { email: email.trim(), password });
      requestClose(() => onAuth(result));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    resetError();
    if (!email.trim()) {
      setError('Vnesi svoj e-poštni naslov.');
      return;
    }
    setBusy(true);
    try {
      await post('/auth/forgot-password', { email: email.trim() });
      setSentTo(email.trim());
      setStep('forgot-sent');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    resetError();
    if (password.length < 8) {
      setError('Geslo mora imeti vsaj 8 znakov.');
      return;
    }
    if (password !== repeat) {
      setError('Gesli se ne ujemata.');
      return;
    }
    setBusy(true);
    try {
      const result = await post('/auth/reset-password', { token: resetToken, password });
      requestClose(() => onAuth(result));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    resetError();
    setBusy(true);
    try {
      await requestCode(sentTo || email.trim());
      setError('');
      setResendCount((c) => c + 1);
      setResendCooldown(RESEND_COOLDOWN_SEC);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const title =
    step === 'email'
      ? 'Registracija'
      : step === 'code'
        ? 'Preveri svojo e-pošto'
        : step === 'password'
          ? 'Nastavi geslo'
          : step === 'forgot'
            ? 'Pozabljeno geslo'
            : step === 'forgot-sent'
              ? 'Preveri svojo e-pošto'
              : step === 'reset'
                ? 'Nastavi novo geslo'
                : 'Prijava';

  return (
    <div className={`auth-overlay${closing ? ' auth-overlay--closing' : ''}`}>
      <div
        className={`auth-card${closing ? ' auth-card--closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          type="button"
          className="auth-card__close"
          onClick={() => requestClose()}
          aria-label="Zapri"
        >
          <X size={24} strokeWidth={1.75} aria-hidden="true" />
        </button>

        <h1 className="auth-card__title">{title}</h1>

        {step === 'email' && (
          <form onSubmit={submitEmail} noValidate>
            <p className="auth-card__desc">
              Vnesi svoj šolski e-poštni naslov. Poslali ti bomo kodo za potrditev.
            </p>
            <div className="field">
              <label className="field__label" htmlFor="auth-email">
                Šolski e-poštni naslov
              </label>
              <input
                id="auth-email"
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
                {busy ? 'Pošiljam …' : 'Pošlji kodo'}
              </button>
            </div>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={submitCode} noValidate>
            <p className="auth-card__desc">
              Kodo smo poslali na <strong>{sentTo || email}</strong>. Vnesi jo spodaj.
            </p>
            <div className="field">
              <label className="field__label" htmlFor="auth-code">
                Koda
              </label>
              <input
                id="auth-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                className="field__input auth-card__code"
                placeholder="••••••"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ''))}
                autoFocus
              />
            </div>
            {error && <p className="auth-card__error">{error}</p>}
            <div className="form-actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  resetError();
                  setCode('');
                  setStep('email');
                }}
              >
                Nazaj
              </button>
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Preverjam …' : 'Potrdi kodo'}
              </button>
            </div>
            <button
              type="button"
              className="auth-card__link"
              onClick={resendCode}
              disabled={busy || resendCooldown > 0 || resendCount >= MAX_RESENDS}
            >
              {resendCount >= MAX_RESENDS
                ? 'Doseženo največje število pošiljanj'
                : resendCooldown > 0
                  ? `Pošlji novo kodo (${resendCooldown} s)`
                  : 'Pošlji novo kodo'}
            </button>
          </form>
        )}

        {step === 'password' && (
          <form onSubmit={submitPassword} noValidate>
            <p className="auth-card__desc">
              Izberi geslo za svoj račun. Potrebuješ vsaj 8 znakov.
            </p>
            <PasswordInput
              id="auth-pw"
              label="Geslo"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <PasswordInput
              id="auth-pw-repeat"
              label="Ponovi geslo"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
            {error && <p className="auth-card__error">{error}</p>}
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Ustvarjam …' : 'Ustvari račun'}
              </button>
            </div>
          </form>
        )}

        {step === 'login' && (
          <form onSubmit={submitLogin} noValidate>
            <p className="auth-card__desc">Prijavi se s svojim e-poštnim naslovom in geslom.</p>
            <div className="field">
              <label className="field__label" htmlFor="auth-login-email">
                E-poštni naslov
              </label>
              <input
                id="auth-login-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="field__input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            </div>
            <PasswordInput
              id="auth-login-pw"
              label="Geslo"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p className="auth-card__error">{error}</p>}
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Prijavljam …' : 'Prijavi se'}
              </button>
            </div>
            <button
              type="button"
              className="auth-card__link"
              onClick={() => {
                resetError();
                setPassword('');
                setStep('forgot');
              }}
            >
              Pozabljeno geslo?
            </button>
          </form>
        )}

        {step === 'forgot' && (
          <form onSubmit={submitForgot} noValidate>
            <p className="auth-card__desc">
              Vnesi svoj e-poštni naslov in poslali ti bomo povezavo za ponastavitev gesla.
            </p>
            <div className="field">
              <label className="field__label" htmlFor="auth-forgot-email">
                E-poštni naslov
              </label>
              <input
                id="auth-forgot-email"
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
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  resetError();
                  setEmail('');
                  setStep('login');
                }}
              >
                Nazaj
              </button>
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Pošiljam …' : 'Pošlji povezavo'}
              </button>
            </div>
          </form>
        )}

        {step === 'forgot-sent' && (
          <div>
            <p className="auth-card__desc">
              Če račun s tem e-poštnim naslovom obstaja, smo nanj poslali povezavo za
              ponastavitev gesla. Povezava velja 30 minut.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  resetError();
                  setEmail('');
                  setStep('login');
                }}
              >
                Nazaj na prijavo
              </button>
            </div>
          </div>
        )}

        {step === 'reset' && (
          <form onSubmit={submitReset} noValidate>
            <p className="auth-card__desc">
              Izberi novo geslo za svoj račun. Potrebuješ vsaj 8 znakov.
            </p>
            <PasswordInput
              id="auth-reset-pw"
              label="Novo geslo"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
            <PasswordInput
              id="auth-reset-pw-repeat"
              label="Ponovi geslo"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
            />
            {error && <p className="auth-card__error">{error}</p>}
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={busy}>
                {busy ? 'Shranjujem …' : 'Shrani novo geslo'}
              </button>
            </div>
          </form>
        )}

        {(step === 'login' || step === 'email') &&
          (step === 'login' ? (
            <button
              type="button"
              className="auth-card__switch"
              onClick={() => {
                resetError();
                setStep('email');
              }}
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              Nimaš še računa? Registriraj se
            </button>
          ) : (
            <button
              type="button"
              className="auth-card__switch"
              onClick={() => {
                resetError();
                setStep('login');
              }}
            >
              <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
              Že imaš račun? Prijavi se
            </button>
          ))}
      </div>
    </div>
  );
}
