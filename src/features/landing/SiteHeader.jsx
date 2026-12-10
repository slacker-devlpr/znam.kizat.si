import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { SiteLink } from './SiteLink.jsx';
import { normalizePath } from './routes.js';
import { content } from './content.js';

export function SiteHeader({ pathname, user, onLogin, onSignup }) {
  const [menuState, setMenuState] = useState('closed');
  const [scrolled, setScrolled] = useState(false);
  const [indicator, setIndicator] = useState({ x: 0, width: 0, opacity: 0 });
  const [theme, setTheme] = useState(() => (
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark'
      : 'light'
  ));
  const buttonRef = useRef(null);
  const headerRef = useRef(null);
  const navRef = useRef(null);
  const current = normalizePath(pathname);

  useEffect(() => {
    setMenuState((state) => state === 'open' ? 'closing' : state);
  }, [pathname]);

  useEffect(() => {
    if (menuState !== 'open') return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setMenuState('closing');
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMenuState('closing');
      }
    };
    // Ob povečanju okna se meni skrije, zato ga ne puščamo odprtega v ozadju.
    const onResize = () => {
      if (window.innerWidth >= 900) setMenuState('closed');
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onResize);
    };
  }, [menuState]);

  // Kapsula dobi ob drsenju navzdol rahlo močnejšo senco, da "vzleti" nad vsebino.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Mehka označba trenutne povezave v navigaciji: izmeri položaj povezave in
  // premakne kazalec nanjo. Ob lebdenju/fokusu kazalec sledi, sicer prikazuje
  // trenutno stran (podobno kazalcu na spodnji kapsuli .tabbar v aplikaciji).
  const moveIndicatorTo = (el) => {
    if (!el) return;
    setIndicator({ x: el.offsetLeft, width: el.offsetWidth, opacity: 1 });
  };

  const resetIndicatorToActive = () => {
    const active = navRef.current?.querySelector('[aria-current="page"]');
    if (active) moveIndicatorTo(active);
    else setIndicator((prev) => ({ ...prev, opacity: 0 }));
  };

  useLayoutEffect(() => {
    resetIndicatorToActive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  useEffect(() => {
    window.addEventListener('resize', resetIndicatorToActive);
    // Pisave se lahko naložijo pozneje in rahlo spremenijo širino povezav.
    document.fonts?.ready?.then(resetIndicatorToActive).catch(() => {});
    return () => window.removeEventListener('resize', resetIndicatorToActive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const handleNavBlur = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) resetIndicatorToActive();
  };

  const navLinks = content.nav.map((item) => (
    <SiteLink
      key={item.to}
      to={item.to}
      className="site-nav__link"
      aria-current={current === item.to ? 'page' : undefined}
      onMouseEnter={(event) => moveIndicatorTo(event.currentTarget)}
      onFocus={(event) => moveIndicatorTo(event.currentTarget)}
    >
      {item.label}
    </SiteLink>
  ));

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('theme', next);
    } catch (error) {
      console.warn('Unable to save theme preference.', error);
    }
    setTheme(next);
  };

  const toggleMenu = () => {
    setMenuState((state) => state === 'open' ? 'closing' : 'open');
  };

  const handleMenuAnimationEnd = (event) => {
    if (event.target === event.currentTarget && menuState === 'closing') {
      setMenuState('closed');
    }
  };

  return (
    <header
      className={`landing-topbar${scrolled ? ' landing-topbar--scrolled' : ''}`}
      ref={headerRef}
    >
      <div className="landing-topbar__inner">
        <SiteLink to="/" className="landing-logo" aria-label={`${content.logo} – domov`}>
          <span className="landing-logo__mark" aria-hidden="true">
            <img className="landing-logo__img" src="/favicon.png" alt="" />
          </span>
          {content.logo}
        </SiteLink>

        <nav
          className="site-nav"
          aria-label="Glavna navigacija"
          ref={navRef}
          onMouseLeave={resetIndicatorToActive}
          onBlur={handleNavBlur}
        >
          <span
            className="site-nav__indicator"
            aria-hidden="true"
            style={{
              transform: `translateX(${indicator.x}px)`,
              width: `${indicator.width}px`,
              opacity: indicator.opacity,
            }}
          />
          {navLinks}
        </nav>

        <div className="landing-topbar__actions">
          {user ? (
            <SiteLink to="/" className="btn btn--primary">
              {content.auth.openApp}
            </SiteLink>
          ) : (
            <>
              <button type="button" className="btn btn--secondary" onClick={onLogin}>
                {content.auth.login}
              </button>
              <button type="button" className="btn btn--primary" onClick={onSignup}>
                {content.auth.signup}
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          className="site-theme-toggle"
          aria-label={theme === 'dark' ? 'Preklopi na svetli način' : 'Preklopi na temni način'}
          aria-pressed={theme === 'dark'}
          title={theme === 'dark' ? 'Svetli način' : 'Temni način'}
          onClick={toggleTheme}
        >
          {theme === 'dark' ? (
            <Sun size={20} strokeWidth={2} aria-hidden="true" />
          ) : (
            <Moon size={20} strokeWidth={2} aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          className="site-menu-btn"
          ref={buttonRef}
          aria-expanded={menuState === 'open'}
          aria-controls="site-menu"
          aria-label={menuState === 'open' ? 'Zapri meni' : 'Odpri meni'}
          onClick={toggleMenu}
        >
          <span
            className={`site-menu-icon${menuState === 'open' ? ' is-open' : ''}`}
            aria-hidden="true"
          >
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>

      {menuState !== 'closed' && (
        <nav
          className={`site-menu${menuState === 'closing' ? ' is-closing' : ''}`}
          id="site-menu"
          aria-label="Meni"
          onAnimationEnd={handleMenuAnimationEnd}
        >
          {content.nav.map((item) => (
            <SiteLink
              key={item.to}
              to={item.to}
              className="site-menu__link"
              aria-current={current === item.to ? 'page' : undefined}
              onClick={() => setMenuState('closing')}
            >
              {item.label}
            </SiteLink>
          ))}
        </nav>
      )}
    </header>
  );
}
