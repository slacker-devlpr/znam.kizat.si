import { useState } from 'react';
import { StickyAuthBar } from './StickyAuthBar.jsx';
import { AuthOverlay } from '../auth/AuthOverlay.jsx';

export function LandingPage({ onAuth }) {
  const [mode, setMode] = useState(null);

  return (
    <>
      <StickyAuthBar
        onSignup={() => setMode('register')}
        onLogin={() => setMode('login')}
      />
      {mode && (
        <AuthOverlay
          mode={mode}
          onClose={() => setMode(null)}
          onAuth={(result) => {
            setMode(null);
            onAuth(result);
          }}
        />
      )}
    </>
  );
}
