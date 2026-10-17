import { useState } from 'react';
import { StickyAuthBar } from './StickyAuthBar.jsx';
import { AuthOverlay } from '../auth/AuthOverlay.jsx';
import { SchoolNotice } from '../auth/SchoolNotice.jsx';

export function LandingPage({ onAuth }) {
  const [mode, setMode] = useState(null);
  const [schoolNotice, setSchoolNotice] = useState(false);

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
          onSchoolNotAllowed={() => {
            setMode(null);
            setSchoolNotice(true);
          }}
          onAuth={(result) => {
            setMode(null);
            onAuth(result);
          }}
        />
      )}
      {schoolNotice && <SchoolNotice onClose={() => setSchoolNotice(false)} />}
    </>
  );
}
