import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StickyAuthBar } from './StickyAuthBar.jsx';
import { AuthOverlay } from '../auth/AuthOverlay.jsx';
import { SchoolNotice } from '../auth/SchoolNotice.jsx';
import { SiteHeader } from './SiteHeader.jsx';
import { SiteFooter } from './SiteFooter.jsx';
import { SiteProvider } from './SiteContext.js';
import { HomePage } from './pages/HomePage.jsx';
import { HowPage } from './pages/HowPage.jsx';
import { AboutPage } from './pages/AboutPage.jsx';
import { HelpPage } from './pages/HelpPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { NOT_FOUND_ROUTE, matchRoute } from './routes.js';
import { useSeo } from './seo.js';
import {
  getNavigationType,
  getSavedScroll,
  prefersReducedMotion,
  useLocation,
} from './router.js';

const PAGES = {
  home: HomePage,
  how: HowPage,
  about: AboutPage,
  help: HelpPage,
  notfound: NotFoundPage,
};

// Mehko prikazovanje vsebine ob drsenju navzdol. Opazuje tudi elemente, ki se
// pojavijo pozneje (npr. po filtriranju), da ne ostanejo nevidni.
function useReveal(root, pageKey) {
  useEffect(() => {
    const container = root.current;
    if (!container) return undefined;
    const pending = () => container.querySelectorAll('[data-reveal]:not(.is-revealed)');

    if (!('IntersectionObserver' in window)) {
      pending().forEach((el) => el.classList.add('is-revealed'));
      return undefined;
    }

    const seen = new WeakSet();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px 0px' }
    );
    const observeNew = () => {
      pending().forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          io.observe(el);
        }
      });
    };
    observeNew();
    const mo = new MutationObserver(observeNew);
    mo.observe(container, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
    };
  }, [root, pageKey]);
}

export function LandingPage({ onAuth, user = null, prerenderRoute = null }) {
  const location = useLocation();
  const route = prerenderRoute || matchRoute(location.pathname) || NOT_FOUND_ROUTE;
  const Page = PAGES[route.id];
  const mainRef = useRef(null);
  const previousPath = useRef(location.pathname);

  const [mode, setMode] = useState(null);
  const [resetToken, setResetToken] = useState(null);
  const [schoolNotice, setSchoolNotice] = useState(false);

  useSeo(route);
  useReveal(mainRef, route.id);

  // Povezava za ponastavitev gesla prispe kot ?reset=<žeton>.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('reset');
    if (token) {
      setResetToken(token);
      const url = new URL(window.location.href);
      url.searchParams.delete('reset');
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  // Položaj drsenja upravljamo sami, da se po pomiku nazaj vrnemo na pravo mesto.
  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    const type = getNavigationType();
    const id = location.hash ? decodeURIComponent(location.hash.slice(1)) : '';
    const target = id ? document.getElementById(id) : null;
    if (target) {
      const smooth = type === 'push' && !prefersReducedMotion();
      target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    } else if (type === 'pop') {
      window.scrollTo(0, getSavedScroll());
    } else if (type === 'push') {
      window.scrollTo(0, 0);
    }
    // Ob navigaciji na drugo stran fokus preselimo na vsebino (bralniki zaslona).
    if (type === 'push' && previousPath.current !== location.pathname) {
      mainRef.current?.focus({ preventScroll: true });
    }
    previousPath.current = location.pathname;
    // Odziv samo na novo navigacijo, ne na vsak izris.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.tick]);

  const closeAuth = () => {
    setMode(null);
    setResetToken(null);
  };

  const handleAuth = (result) => {
    setMode(null);
    setResetToken(null);
    onAuth(result);
  };

  const site = useMemo(
    () => ({
      user,
      openSignup: () => setMode('register'),
      openLogin: () => setMode('login'),
    }),
    [user]
  );

  return (
    <SiteProvider value={site}>
      <div className={`landing${prerenderRoute ? ' landing--prerender' : ''}`}>
        <a className="skip-link" href="#glavna-vsebina">
          Preskoči na vsebino
        </a>

        <SiteHeader
          pathname={prerenderRoute ? route.path : location.pathname}
          user={user}
          onLogin={site.openLogin}
          onSignup={site.openSignup}
        />

        <main id="glavna-vsebina" className="site-main" tabIndex={-1} ref={mainRef}>
          <Page prerender={Boolean(prerenderRoute)} />
        </main>

        <SiteFooter />

        <StickyAuthBar user={user} onSignup={site.openSignup} onLogin={site.openLogin} />
        {(mode || resetToken) && (
          <AuthOverlay
            mode={resetToken ? 'reset' : mode}
            resetToken={resetToken || undefined}
            onClose={closeAuth}
            onSchoolNotAllowed={() => {
              setMode(null);
              setSchoolNotice(true);
            }}
            onAuth={handleAuth}
          />
        )}
        {schoolNotice && <SchoolNotice onClose={() => setSchoolNotice(false)} />}
      </div>
    </SiteProvider>
  );
}
