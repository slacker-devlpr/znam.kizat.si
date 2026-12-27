import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function isVisible(element) {
  return element.getClientRects().length > 0 && !element.hasAttribute('hidden');
}

export function trackFocusInput(doc = document) {
  const onPointer = () => doc.documentElement.removeAttribute('data-keyboard-focus');
  const onKeyDown = (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Shift') return;
    doc.documentElement.setAttribute('data-keyboard-focus', '');
  };

  const capture = { capture: true };
  doc.addEventListener('pointerdown', onPointer, capture);
  doc.addEventListener('mousedown', onPointer, capture);
  doc.addEventListener('touchstart', onPointer, capture);
  doc.addEventListener('keydown', onKeyDown, capture);

  return () => {
    doc.removeEventListener('pointerdown', onPointer, capture);
    doc.removeEventListener('mousedown', onPointer, capture);
    doc.removeEventListener('touchstart', onPointer, capture);
    doc.removeEventListener('keydown', onKeyDown, capture);
  };
}

export function isTopmostModal(modal) {
  const modals = document.querySelectorAll('[data-modal-focus-root]');
  return modals[modals.length - 1] === modal;
}

export function useModalFocus(modalRef, active = true) {
  const returnFocusRef = useRef(null);

  if (!active) {
    returnFocusRef.current = null;
  } else if (!returnFocusRef.current && typeof document !== 'undefined') {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  useEffect(() => {
    if (!active || !modalRef.current) return undefined;

    const modal = modalRef.current;
    const previouslyFocused = returnFocusRef.current;

    const focusableElements = () =>
      Array.from(modal.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isVisible);

    const focusInitialElement = () => {
      if (
        modal.contains(document.activeElement) &&
        document.activeElement instanceof HTMLElement &&
        isVisible(document.activeElement)
      ) {
        return;
      }

      const initial =
        modal.querySelector('[data-autofocus]') ??
        focusableElements()[0] ??
        modal;
      initial.focus({ preventScroll: true });
    };

    modal.setAttribute('data-modal-focus-root', '');
    modal.setAttribute('tabindex', '-1');
    focusInitialElement();

    const onKeyDown = (event) => {
      if (event.key !== 'Tab' || !isTopmostModal(modal)) return;

      const focusable = focusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        modal.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const focusedInside = modal.contains(document.activeElement);

      if (event.shiftKey && (document.activeElement === first || !focusedInside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !focusedInside)) {
        event.preventDefault();
        first.focus();
      }
    };

    const onFocusIn = (event) => {
      if (isTopmostModal(modal) && !modal.contains(event.target)) {
        focusInitialElement();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      modal.removeAttribute('data-modal-focus-root');

      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, modalRef]);
}
