import { ArrowRight } from 'lucide-react';
import { PrimaryCta } from './PrimaryCta.jsx';
import { content } from '../content.js';

// Zaključni klic k dejanju na dnu javnih strani.
export function ClosingCta() {
  return (
    <section className="closing" data-reveal>
      <div className="landing-section">
        <div className="closing__card">
          <span className="closing__orb closing__orb--a" aria-hidden="true" />
          <span className="closing__orb closing__orb--b" aria-hidden="true" />
          <span className="closing__blob" aria-hidden="true" />
          <h2 className="closing__title">{content.footer.title}</h2>
          <p className="closing__text">{content.footer.text}</p>
          <div className="closing__cta-wrap">
            <PrimaryCta
              className="closing__cta"
              icon={<ArrowRight size={20} strokeWidth={2} aria-hidden="true" />}
            >
              {content.footer.cta}
            </PrimaryCta>
          </div>
        </div>
      </div>
    </section>
  );
}
