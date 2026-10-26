import { useEffect, useState } from 'react';
import { LandingPage } from './features/landing/LandingPage.jsx';
import { AppShell } from './features/study/AppShell.jsx';
import { LoadingScreen } from './features/study/shared/components/LoadingScreen.jsx';
import { api } from './features/study/shared/lib/api.js';

const TITLE_LANDING = 'Znam – Brezplačen AI tutor in pametno učenje';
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

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [bootingVariant] = useState(() => (readAuthHint() ? 'app' : 'landing'));

  // Ob zagonu preveri, ali seja (HttpOnly piškotek) še velja.
  useEffect(() => {
    (async () => {
      try {
        const data = await api('GET', '/me');
        const nextUser = data.user || null;
        setUser(nextUser);
        writeAuthHint(Boolean(nextUser));
      } catch {
        setUser(null);
        writeAuthHint(false);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  // Naslov zavihka: marketinški naslov na ciljni strani, ime aplikacije v notranjosti.
  useEffect(() => {
    document.title = user ? TITLE_APP : TITLE_LANDING;
  }, [user]);

  const handleAuth = (result) => {
    const nextUser = result?.user || null;
    setUser(nextUser);
    writeAuthHint(Boolean(nextUser));
  };

  const handleSignOut = async () => {
    try {
      await api('POST', '/auth/logout');
    } catch {
      /* seja je lahko že potekla — nadaljuj z odjavo */
    }
    setUser(null);
    writeAuthHint(false);
  };

  if (booting) {
    return <LoadingScreen variant={bootingVariant} />;
  }

  if (user) {
    return <AppShell user={user} onSignOut={handleSignOut} />;
  }

  return <LandingPage onAuth={handleAuth} />;
}

