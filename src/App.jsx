import { useEffect, useState } from 'react';
import { LandingPage } from './landing/LandingPage.jsx';
import { AppShell } from './app/AppShell.jsx';
import { api } from './app/lib/api.js';
import { getToken, setToken, clearToken } from './lib/session.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  // Ob zagonu preveri, ali je shranjena seja še veljavna.
  useEffect(() => {
    (async () => {
      const token = getToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const data = await api('GET', '/me');
        setUser(data.user);
      } catch {
        clearToken();
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const handleAuth = (result) => {
    if (result?.token) setToken(result.token);
    setUser(result?.user || null);
  };

  const handleSignOut = async () => {
    try {
      await api('POST', '/auth/logout');
    } catch {
      /* seja je lahko že potekla — nadaljuj z odjavo */
    }
    clearToken();
    setUser(null);
  };

  if (booting) {
    return (
      <div className="app">
        <div className="app-state">
          <span className="app-state__spinner" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (user) {
    return <AppShell user={user} onSignOut={handleSignOut} />;
  }

  return <LandingPage onAuth={handleAuth} />;
}

