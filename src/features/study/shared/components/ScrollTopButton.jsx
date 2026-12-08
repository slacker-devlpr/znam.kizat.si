import { ArrowDown, ArrowUp } from 'lucide-react';

function ScrollButton({ visible, scrollRef, className = '', direction }) {
  const isBottom = direction === 'bottom';
  const Icon = isBottom ? ArrowDown : ArrowUp;

  return (
    <button
      type="button"
      className={`icon-btn scroll-top ${className}${visible ? ' is-visible' : ''}`}
      aria-label={isBottom ? 'Na dno pogovora' : 'Nazaj na vrh'}
      aria-hidden={!visible}
      disabled={!visible}
      onClick={() => {
        const target = scrollRef ? scrollRef.current : window;
        if (!target) return;
        target.scrollTo({
          top: isBottom
            ? target === window
              ? (document.scrollingElement || document.documentElement).scrollHeight
              : target.scrollHeight
            : 0,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }}
    >
      <Icon size={22} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

export function ScrollTopButton(props) {
  return <ScrollButton {...props} direction="top" />;
}

export function ScrollBottomButton(props) {
  return <ScrollButton {...props} direction="bottom" />;
}
