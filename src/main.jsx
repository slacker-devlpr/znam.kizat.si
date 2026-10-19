import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import 'katex/dist/katex.min.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/buttons.css';
import './styles/landing.css';
import './landing/landing.css';
import './auth/auth.css';
import './app/styles/layout.css';
import './app/styles/nav.css';
import './app/styles/controls.css';
import './app/styles/overlays.css';
import './app/styles/decks.css';
import './app/styles/home.css';
import './app/styles/settings.css';
import './app/styles/addcard.css';
import './app/styles/practice.css';
import './app/styles/tutor.css';
import './app/styles/desktop.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
