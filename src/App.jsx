import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LoadingScreen } from './features/study/shared/components/LoadingScreen.jsx';
import { api } from './features/study/shared/lib/api.js';
import { playUiSound } from './features/study/shared/lib/sounds.js';
import { navigate, useLocation } from './features/landing/router.js';
import { matchRoute } from './features/landing/routes.js';

const loadLandingPage = () =>
  import('./features/landing/LandingPage.jsx').then(({ LandingPage }) => ({
    default: LandingPage,
  }));
const loadAppShell = () =>
  import('./features/study/AppShell.jsx').then(({ AppShell }) => ({
    default: AppShell,
  }));
const LandingPage = lazy(loadLandingPage);
const AppShell = lazy(loadAppShell);

const TITLE_APP = 'znam.kizat.si';

// HttpOnly piškotka JavaScript ne vidi, zato si zadnje znano stanje prijave
// zapomnimo sami in ga uporabimo za izbiro pravega skeleta med nalaganjem.
const AUTH_HINT_KEY = 'znam_has_session';

function readAuthHint() {
  try {
    return localStorage.getItem(AUTH_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeAuthHint(hasSession) {
  try {
    if (hasSession) {
      localStorage.setItem(AUTH_HINT_KEY, '1');
    } else {
      localStorage.removeItem(AUTH_HINT_KEY);
    }
  } catch {
    /* ignore */
  }
}

// Javne informativne strani (/kako-deluje, /o-znamu, /pomoc) so dostopne vsem.
// Domača pot (/) in neznane poti za prijavljenega uporabnika odprejo aplikacijo.
function isAppPath(pathname) {
  const route = matchRoute(pathname);
  return !route || route.id === 'home';
}

export default function App() {
  const { pathname } = useLocation();
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authHint] = useState(readAuthHint);
  const [bootingVariant] = useState(() => {
    if (!isAppPath(window.location.pathname)) return 'page';
    if (authHint) return 'app';
    return matchRoute(window.location.pathname) ? 'landing' : 'page';
  });
  const initialDecksRequestRef = useRef(null);
  const showApp = Boolean(user) && isAppPath(pathname);

  useEffect(() => {
    const handleButtonClick = (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button, [role="button"]');
      if (
        !button ||
        button.matches(':disabled, [aria-disabled="true"], [data-sound="none"], .card3d, .card3d__flip')
      ) {
        return;
      }
      const sound = button.dataset.sound ||
        (button.matches('.tabbar__item, .deckcard__hit, .chatitem__hit, .flashcard__preview-trigger') ? 'navigate'
          : button.matches('[role="switch"], [aria-pressed], .deckfilter__chip') ? 'select'
            : 'click');
      playUiSound(sound);
    };

    document.addEventListener('click', handleButtonClick, true);
    return () => document.removeEventListener('click', handleButtonClick, true);
  }, []);

  // Ob zagonu preveri, ali seja (HttpOnly piškotek) še velja.
  useEffect(() => {
    if (bootingVariant === 'app') {
      void loadAppShell().catch((error) => {
        console.error('Unable to preload the app shell.', error);
      });
    } else {
      void loadLandingPage().catch((error) => {
        console.error('Unable to preload the landing page.', error);
      });
    }

    (async () => {
      try {
        const data = await api('GET', '/boot');
        const nextUser = data.user || null;
        if (nextUser) {
          initialDecksRequestRef.current = Promise.resolve({
            data: { decks: data.decks || [] },
          });
        } else {
          initialDecksRequestRef.current = null;
        }
        setUser(nextUser);
        writeAuthHint(Boolean(nextUser));
      } catch {
        initialDecksRequestRef.current = null;
        setUser(null);
        writeAuthHint(false);
      } finally {
        setBooting(false);
      }
    })();
  }, [bootingVariant]);

  // Naslov zavihka v aplikaciji; javne strani nastavijo svoj naslov same.
  useEffect(() => {
    if (showApp) document.title = TITLE_APP;
  }, [showApp]);

  const handleAuth = (result) => {
    const nextUser = result?.user || null;
    if (nextUser) {
      initialDecksRequestRef.current = api('GET', '/boot').then(
        (data) => ({ data: { decks: data.decks || [] } }),
        (error) => ({ error })
      );
      // Po prijavi z informativne strani vedno odpremo aplikacijo.
      if (!isAppPath(window.location.pathname)) navigate('/', { replace: true });
    } else {
      initialDecksRequestRef.current = null;
    }
    setUser(nextUser);
    writeAuthHint(Boolean(nextUser));
  };

  const handleSignOut = async () => {
    try {
      await api('POST', '/auth/logout');
    } catch {
      /* seja je lahko že potekla — nadaljuj z odjavo */
    }
    initialDecksRequestRef.current = null;
    setUser(null);
    writeAuthHint(false);
  };

  if (booting) {
    return <LoadingScreen variant={bootingVariant} pathname={pathname} hasSession={authHint} />;
  }

  if (showApp) {
    return (
      <Suspense fallback={<LoadingScreen variant="app" />}>
        <AppShell
          user={user}
          onSignOut={handleSignOut}
          initialDecksRequest={initialDecksRequestRef.current}
        />
      </Suspense>
    );
  }

  return (
    <Suspense
      fallback={
        <LoadingScreen
          variant={matchRoute(pathname)?.id === 'home' ? 'landing' : 'page'}
          pathname={pathname}
          hasSession={Boolean(user)}
        />
      }
    >
      <LandingPage onAuth={handleAuth} user={user} />
    </Suspense>
  );
}
