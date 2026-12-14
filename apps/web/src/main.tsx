// The browser starts here (see index.html): load the styles, then draw the app into <div id="root">.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import './app/global.css';
import { App } from './app/App.tsx';
import { registerServiceWorker } from './app/serviceWorker.ts';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Keeps the app's files on the device, so it also starts without a connection.
registerServiceWorker();
