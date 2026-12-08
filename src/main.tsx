import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { ensureDataRestored } from './utils/storage';

async function bootstrap() {
  // Restore from IndexedDB backup if localStorage was cleared or stale
  try {
    await ensureDataRestored();
  } catch (e) {
    console.warn('Data restore skipped', e);
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

bootstrap();