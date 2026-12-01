import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { lockScroll, unlockScroll } from '../../../../shared/lib/scrollLock.js';
import { isTopmostModal, useModalFocus } from '../../../../shared/lib/useModalFocus.js';
import { attachSheetDrag } from '../lib/sheetDrag.js';

export const SHEET_CLOSE_MS = 200;
const SheetCloseContext = createContext(null);

export function useSheetClose() {
  return useContext(SheetCloseContext);
}

export function Sheet({
  title,
  // `title` ostane navaden niz (uporabi se tudi za aria-label), `titleContent`
  // pa lahko vsebuje obogateno vsebino, npr. izrisan Markdown/LaTeX.
  titleContent,
  onClose,
  children,
  footer,
  dismissable = true,
  dragToClose,
  closeOnBackdrop = true,
  leaving,
  dataDeckColor,
  className,
}) {
  const [closing, setClosing] = useState(false);
  const [entered, setEntered] = useState(false);
  const closingRef = useRef(false);
  const timeoutRef = useRef(null);
  const sheetRef = useRef(null);
  const overlayRef = useRef(null);
  useModalFocus(sheetRef);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [dragging, setDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);
  const [settling, setSettling] = useState(false);
  const dismissableRef = useRef(dismissable);
  dismissableRef.current = dismissable;
  // Vlečenje je lahko dovoljeno tudi pri plošči, ki je sicer ni
  // mogoče zapreti s klikom na ozadje ali tipko Escape.
  const canDragToClose = dragToClose ?? dismissable;
  const dragToCloseRef = useRef(canDragToClose);
  dragToCloseRef.current = canDragToClose;
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;
  const closeOnBackdropRef = useRef(closeOnBackdrop);
  closeOnBackdropRef.current = closeOnBackdrop;

  // Zaprtje, ki ga sproži gumb znotraj plošče (npr. »Prekliči«, »Shrani«).
  // Takšno zaprtje je vedno dovoljeno; `dismissable` omejuje zapiranje s
  // klikom na ozadje ali s tipko Escape, `dragToClose` pa vlečenje.
  const closeSheet = (closeOffset = 0) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setDragging(false);
    setSettling(false);
    setDragOffset(closeOffset);
    setClosing(true);
    timeoutRef.current = window.setTimeout(() => onCloseRef.current(), SHEET_CLOSE_MS);
  };

  const requestClose = (closeOffset = 0, force = false) => {
    if (!force && !dismissableRef.current) return;
    closeSheet(closeOffset);
  };

  const requestBackdropClose = () => {
    if (!closeOnBackdropRef.current) return;
    requestClose();
  };

  useEffect(() => {
    const sheet = sheetRef.current;
    return attachSheetDrag(sheet, {
      canStart: () =>
        window.matchMedia('(max-width: 767px)').matches &&
        dragToCloseRef.current && !closingRef.current && !leavingRef.current &&
        isTopmostModal(sheet),
      onStart: () => {
        setEntered(true);
        setSettling(false);
        setDragging(true);
      },
      onMove: setDragOffset,
      onFinish: (offset, shouldClose) => {
        setDragging(false);
        if (shouldClose) requestClose(offset, true);
        else {
          setDragOffset(0);
          setSettling(offset > 0);
        }
      },
    });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && isTopmostModal(sheetRef.current)) requestClose();
    };
    window.addEventListener('keydown', onKey);
    lockScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockScroll();
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
    // requestClose uporablja samo referenco — varno ujeti prvo vrednost.
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const overlay = overlayRef.current;
    if (!viewport || !overlay) return undefined;

    const updateViewport = () => {
      overlay.style.setProperty('--sheet-viewport-top', `${viewport.offsetTop}px`);
      overlay.style.setProperty('--sheet-viewport-height', `${viewport.height}px`);
    };

    updateViewport();
    viewport.addEventListener('resize', updateViewport);
    viewport.addEventListener('scroll', updateViewport);
    return () => {
      viewport.removeEventListener('resize', updateViewport);
      viewport.removeEventListener('scroll', updateViewport);
    };
  }, []);

  const isClosing = closing || leaving;
  const sheetClassName = [
    'sheet',
    className,
    !entered && !isClosing && 'sheet--entering',
    dragging && 'sheet--dragging',
    settling && 'sheet--settling',
    isClosing && 'sheet--closing',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={overlayRef}
      className={`sheet-overlay${isClosing ? ' sheet-overlay--closing' : ''}`}
      onClick={requestBackdropClose}
    >
      <div
        ref={sheetRef}
        className={sheetClassName}
        data-deck-color={dataDeckColor}
        style={{
          '--sheet-drag-offset': `${dragOffset}px`,
          transform: dragging || dragOffset > 0 ? `translateY(${dragOffset}px)` : undefined,
        }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && event.animationName === 'sheet-up') {
            setEntered(true);
          }
        }}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === 'transform') {
            setSettling(false);
          }
        }}
      >
        <div className="sheet__handle" aria-hidden="true" />
        {(titleContent || title) && (
          <h2 className="sheet__title">{titleContent || title}</h2>
        )}
        <SheetCloseContext.Provider value={closeSheet}>
          <div className="sheet__body">{children}</div>
          {footer && <div className="sheet__footer">{footer}</div>}
        </SheetCloseContext.Provider>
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

// Gumb, ki najprej izvede akcijo in nato ploščo zapre z animacijo.
export function SheetAction({ className, onAction, children, ...rest }) {
  const close = useSheetClose();
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        onAction?.();
        if (close) close();
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
