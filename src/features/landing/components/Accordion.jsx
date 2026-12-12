import { useCallback, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { RichText } from './RichText.jsx';

// Stanje odprtih elementov harmonike; več elementov je lahko odprtih hkrati.
export function useOpenSet(initial = []) {
  const [open, setOpen] = useState(() => new Set(initial));
  const toggle = useCallback((id) => {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const show = useCallback((id) => {
    setOpen((current) => (current.has(id) ? current : new Set(current).add(id)));
  }, []);
  return { open, toggle, show };
}

// Dostopna harmonika: gumb z aria-expanded, ki nadzoruje območje z odgovorom.
export function Accordion({ items, open, onToggle, forceOpen = false }) {
  return (
    <div className="acc" data-reveal>
      {items.map((item) => {
        const isOpen = forceOpen || open.has(item.id);
        return (
          <div className={`acc__item${isOpen ? ' is-open' : ''}`} id={item.id} key={item.id}>
            <h3 className="acc__heading">
              <button
                type="button"
                className="acc__btn"
                id={`${item.id}-btn`}
                aria-expanded={isOpen}
                aria-controls={`${item.id}-panel`}
                onClick={() => onToggle(item.id)}
              >
                <span>{item.q}</span>
                <ChevronDown className="acc__chev" size={20} strokeWidth={2} aria-hidden="true" />
              </button>
            </h3>
            <div
              className="acc__panel"
              id={`${item.id}-panel`}
              role="region"
              aria-labelledby={`${item.id}-btn`}
              hidden={!isOpen}
            >
              <p>
                <RichText text={item.a} />
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
