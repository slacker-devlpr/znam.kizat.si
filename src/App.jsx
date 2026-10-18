import { useEffect, useState } from 'react';
import { LandingPage } from './landing/LandingPage.jsx';
import { AppShell } from './app/AppShell.jsx';
import { LoadingScreen } from './app/components/LoadingScreen.jsx';
import { api } from './app/lib/api.js';

const TITLE_LANDING = 'Znam: brezplačno učenje s flashcardi';
const TITLE_APP = 'znam.kizat.si';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  // Ob zagonu preveri, ali seja (HttpOnly piškotek) še velja.
  useEffect(() => {
    (async () => {
      try {
        const data = await api('GET', '/me');
        setUser(data.user || null);
      } catch {
        setUser(null);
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
    setUser(result?.user || null);
  };

  const handleSignOut = async () => {
    try {
      await api('POST', '/auth/logout');
    } catch {
      /* seja je lahko že potekla — nadaljuj z odjavo */
    }
    setUser(null);
  };

  if (booting) {
    return <LoadingScreen />;
  }

  if (user) {
    return <AppShell user={user} onSignOut={handleSignOut} />;
  }

  return <LandingPage onAuth={handleAuth} />;
}

