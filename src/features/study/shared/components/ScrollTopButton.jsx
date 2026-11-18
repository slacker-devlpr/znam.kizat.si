import { ArrowUp } from 'lucide-react';

export function ScrollTopButton({ visible, scrollRef, className = '' }) {
  return (
    <button
      type="button"
      className={`icon-btn scroll-top ${className}${visible ? ' is-visible' : ''}`}
      aria-label="Nazaj na vrh"
      aria-hidden={!visible}
      disabled={!visible}
      onClick={() => {
        const target = scrollRef ? scrollRef.current : window;
        target.scrollTo({
          top: 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }}
    >
      <ArrowUp size={22} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}
