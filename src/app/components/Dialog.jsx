import { useEffect, useRef } from 'react';

export function Dialog({
  title,
  description,
  confirmLabel = 'Potrdi',
  cancelLabel = 'Prekliči',
  danger = false,
  dismissable = true,
  onConfirm,
  onCancel,
  children,
  className = '',
  role = 'alertdialog',
}) {
  const dismissableRef = useRef(dismissable);
  dismissableRef.current = dismissable;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && dismissableRef.current) onCancel();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onCancel]);

  const handleOverlayClick = () => {
    if (dismissableRef.current) onCancel();
  };

  return (
    <div className="dialog-overlay" onClick={handleOverlayClick}>
      <div
        className={`dialog${className ? ` ${className}` : ''}`}
        role={role}
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="dialog__title">{title}</h2>
        {description && <p className="dialog__desc">{description}</p>}
        {children}
        <div className="dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          {confirmLabel && (
            <button
              type="button"
              className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
              onClick={onConfirm}
            >
              {confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
