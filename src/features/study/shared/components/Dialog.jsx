import { useEffect, useRef, useState } from 'react';
import { lockScroll, unlockScroll } from '../../../../shared/lib/scrollLock.js';
import { isTopmostModal, useModalFocus } from '../../../../shared/lib/useModalFocus.js';

// Trajanje izhodne animacije pogovornega okna (ujemati se mora s CSS).
export const DIALOG_CLOSE_MS = 200;

export function Dialog({
  title,
  description,
  confirmLabel = 'Potrdi',
  confirmDisabled = false,
  cancelLabel = 'Prekliči',
  cancelButtonClassName = 'btn--secondary',
  danger = false,
  dismissable = true,
  onConfirm,
  onCancel,
  children,
  className = '',
  role = 'alertdialog',
  dataDeckColor,
}) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);

  const dismissableRef = useRef(dismissable);
  dismissableRef.current = dismissable;
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const finish = (callback) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    timeoutRef.current = window.setTimeout(() => callback(), DIALOG_CLOSE_MS);
  };

  const requestCancel = () => finish(() => onCancelRef.current());

  const requestDismiss = () => {
    if (!dismissableRef.current) return;
    requestCancel();
  };

  const requestConfirm = () => finish(() => onConfirmRef.current());

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && isTopmostModal(dialogRef.current)) requestDismiss();
    };
    window.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleOverlayClick = () => requestDismiss();

  return (
    <div
      className={`dialog-overlay${closing ? ' dialog-overlay--closing' : ''}`}
      onClick={handleOverlayClick}
    >
      <div
        ref={dialogRef}
        className={`dialog${closing ? ' dialog--closing' : ''}${className ? ` ${className}` : ''}`}
        data-deck-color={dataDeckColor}
        role={role}
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="dialog__title">{title}</h2>
        {description && <p className="dialog__desc">{description}</p>}
        {children}
        <div className="dialog__actions">
          <button type="button" className={`btn ${cancelButtonClassName}`} onClick={requestCancel}>
            {cancelLabel}
          </button>
          {confirmLabel && (
            <button
              type="button"
              className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
              disabled={confirmDisabled}
              onClick={requestConfirm}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
