// Skeletni zasloni med nalaganjem (namesto vrtljivega kroga).
// 'app' — glavna aplikacija (seznam kompletov), 'landing' — ciljna stran.
// Postavitev uporablja iste razrede kot pravi zasloni, da se dimenzije ujemajo.
import { readSkeletonCount } from '../lib/utils.js';

function AppSkeleton() {
  const count = readSkeletonCount('znam_deck_count', 4);
  return (
    <div className="app app-loading" role="status" aria-label="Nalagam">
      <header className="apptopbar">
        <div className="apptopbar__inner">
          <span className="skeleton app-loading__brand" />
          <span className="skeleton app-loading__tokens" />
        </div>
      </header>
      <main className="app__main">
        <div className="page">
          <div className="page-head">
            <span className="skeleton app-loading__heading" />
            <span className="skeleton app-loading__button" />
          </div>
          <ul className="decklist">
            {Array.from({ length: count }).map((_, i) => (
              <li key={i}>
                <div className="deckcard">
                  <div className="deckcard__hit">
                    <span className="skeleton app-loading__name" />
                    <span className="skeleton app-loading__meta" />
                  </div>
                  <div className="deckcard__footer">
                    <div className="deckcard__progress">
                      <span className="skeleton app-loading__bar" />
                      <span className="skeleton app-loading__fraction" />
                    </div>
                    <span className="skeleton app-loading__play" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <nav className="tabbar" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <span key={i} className="app-loading__nav-item">
            <span className="skeleton app-loading__nav-icon" />
            <span className="skeleton app-loading__nav-label" />
          </span>
        ))}
      </nav>
    </div>
  );
}

function LandingSkeleton() {
  return (
    <div className="landing landing-skeleton" role="status" aria-label="Nalagam">
      <header className="landing-topbar">
        <div className="landing-topbar__inner">
          <span className="skeleton landing-skeleton__logo" />
          <div className="landing-topbar__actions">
            <span className="skeleton landing-skeleton__btn" />
            <span className="skeleton landing-skeleton__btn landing-skeleton__btn--accent" />
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="hero__inner">
            <div className="hero__copy">
              <span className="skeleton landing-skeleton__badge" />
              <div className="landing-skeleton__text">
                <span className="skeleton landing-skeleton__title-line" />
                <span className="skeleton landing-skeleton__title-line landing-skeleton__title-line--short" />
                <span className="skeleton landing-skeleton__subtitle-line landing-skeleton__subtitle-line--first" />
                <span className="skeleton landing-skeleton__subtitle-line landing-skeleton__subtitle-line--short" />
              </div>
              <span className="skeleton landing-skeleton__cta" />
            </div>
            <span className="skeleton landing-skeleton__demo" />
          </div>
        </section>
      </main>

      <div className="authbar" aria-hidden="true">
        <div className="authbar__inner">
          <span className="skeleton landing-skeleton__authbar-btn" />
          <span className="skeleton landing-skeleton__authbar-btn" />
        </div>
      </div>
    </div>
  );
}

export function LoadingScreen({ variant = 'app' }) {
  return variant === 'landing' ? <LandingSkeleton /> : <AppSkeleton />;
}
