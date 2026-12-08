import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './styles/index.css';
import App from './App.jsx';
import { trackFocusInput } from './shared/lib/useModalFocus.js';
import { trackVisualViewport } from './shared/lib/visualViewport.js';

trackFocusInput();
trackVisualViewport();
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
