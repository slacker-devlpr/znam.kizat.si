import { createContext, useContext, useEffect, useRef, useState } from 'react';

const CLOSE_MS = 200;

const SheetCloseContext = createContext(null);

export function useSheetClose() {
  return useContext(SheetCloseContext);
}

export function Sheet({ title, onClose, children, footer, dismissable = true }) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissableRef = useRef(dismissable);
  dismissableRef.current = dismissable;

  const requestClose = () => {
    if (!dismissableRef.current) return;
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    timeoutRef.current = window.setTimeout(() => onCloseRef.current(), CLOSE_MS);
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
    // requestClose uporablja samo referenco — varno ujeti prvo vrednost.
  }, []);

  return (
    <div
      className={`sheet-overlay${closing ? ' sheet-overlay--closing' : ''}`}
      onClick={requestClose}
    >
      <div
        className={`sheet${closing ? ' sheet--closing' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet__handle" aria-hidden="true" />
        {title && <h2 className="sheet__title">{title}</h2>}
        <div className="sheet__body">
          <SheetCloseContext.Provider value={requestClose}>
            {children}
          </SheetCloseContext.Provider>
        </div>
        {footer && <div className="sheet__footer">{footer}</div>}
      </div>
    </div>
  );
}

// Gumb, ki zapre ploščo z animacijo (za gumbe znotraj plošče, npr. »Prekliči«).
export function SheetCloseButton({ className, onClose, children }) {
  const close = useSheetClose();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        if (close) {
          close();
        } else {
          onClose?.();
        }
      }}
    >
      {children}
    </button>
  );
}

