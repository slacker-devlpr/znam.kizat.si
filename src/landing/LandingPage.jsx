import { useEffect, useState } from 'react';
import { StickyAuthBar } from './StickyAuthBar.jsx';
import { AuthOverlay } from '../auth/AuthOverlay.jsx';
import { SchoolNotice } from '../auth/SchoolNotice.jsx';

export function LandingPage({ onAuth }) {
  const [mode, setMode] = useState(null);
  const [resetToken, setResetToken] = useState(null);
  const [schoolNotice, setSchoolNotice] = useState(false);

  // Povezava za ponastavitev gesla prispe kot ?reset=<žeton>.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('reset');
    if (token) {
      setResetToken(token);
      // Počisti naslov, da osvežitev ali deljenje povezave ne ponovi koraka.
      const url = new URL(window.location.href);
      url.searchParams.delete('reset');
      window.history.replaceState({}, '', url);
    }
  }, []);

  const closeAuth = () => {
    setMode(null);
    setResetToken(null);
  };

  const handleAuth = (result) => {
    setMode(null);
    setResetToken(null);
    onAuth(result);
  };

  return (
    <>
      <StickyAuthBar
        onSignup={() => setMode('register')}
        onLogin={() => setMode('login')}
      />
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
    </>
  );
}
