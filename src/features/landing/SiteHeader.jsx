import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { SiteLink } from './SiteLink.jsx';
import { normalizePath } from './routes.js';
import { content } from './content.js';

export function SiteHeader({ pathname, user, onLogin, onSignup }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => (
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark'
      ? 'dark'
      : 'light'
  ));
  const buttonRef = useRef(null);
  const headerRef = useRef(null);
  const current = normalizePath(pathname);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (event) => {
      if (headerRef.current && !headerRef.current.contains(event.target)) setMenuOpen(false);
    };
    // Ob povečanju okna se meni skrije, zato ga ne puščamo odprtega v ozadju.
    const onResize = () => {
      if (window.innerWidth >= 900) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const navLinks = content.nav.map((item) => (
    <SiteLink
      key={item.to}
      to={item.to}
      className="site-nav__link"
      aria-current={current === item.to ? 'page' : undefined}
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

  return (
    <header className="landing-topbar" ref={headerRef}>
      <div className="landing-topbar__inner">
        <SiteLink to="/" className="landing-logo" aria-label={`${content.logo} – domov`}>
          <span className="landing-logo__mark" aria-hidden="true">
            <img className="landing-logo__img" src="/favicon.png" alt="" />
          </span>
          {content.logo}
        </SiteLink>

        <nav className="site-nav" aria-label="Glavna navigacija">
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
          aria-expanded={menuOpen}
          aria-controls="site-menu"
          aria-label={menuOpen ? 'Zapri meni' : 'Odpri meni'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className={`site-menu-icon${menuOpen ? ' is-open' : ''}`} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>

      {menuOpen && (
        <nav className="site-menu" id="site-menu" aria-label="Meni">
          {content.nav.map((item) => (
            <SiteLink
              key={item.to}
              to={item.to}
              className="site-menu__link"
              aria-current={current === item.to ? 'page' : undefined}
            >
              {item.label}
            </SiteLink>
          ))}
        </nav>
      )}
    </header>
  );
}
