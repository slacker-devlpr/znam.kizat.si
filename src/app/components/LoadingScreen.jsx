// Skeletni zasloni med nalaganjem (namesto vrtljivega kroga).
// 'app' — glavna aplikacija (seznam kompletov), 'landing' — ciljna stran.

function AppSkeleton() {
  return (
    <div className="app app-loading" role="status" aria-label="Nalagam">
      <div className="app-loading__topbar">
        <div className="app-loading__topbar-inner">
          <span className="skeleton app-loading__brand" />
          <span className="skeleton app-loading__tokens" />
        </div>
      </div>
      <div className="app-loading__main">
        <div className="app-loading__head">
          <span className="skeleton app-loading__heading" />
          <span className="skeleton app-loading__button" />
        </div>
        <div className="app-loading__list">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="app-loading__card">
              <span className="skeleton app-loading__name" />
              <span className="skeleton app-loading__meta" />
              <div className="app-loading__footer">
                <span className="skeleton app-loading__progress" />
                <span className="skeleton app-loading__play" />
              </div>
            </div>
          ))}
        </div>
      </div>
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
              <span className="skeleton landing-skeleton__title" />
              <span className="skeleton landing-skeleton__title landing-skeleton__title--short" />
              <span className="skeleton landing-skeleton__subtitle" />
              <span className="skeleton landing-skeleton__cta" />
            </div>
            <span className="skeleton landing-skeleton__demo" />
          </div>
        </section>
      </main>
    </div>
  );
}

export function LoadingScreen({ variant = 'app' }) {
  return variant === 'landing' ? <LandingSkeleton /> : <AppSkeleton />;
}
