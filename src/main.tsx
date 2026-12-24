import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import {
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  parseStoredTheme,
} from './utils/theme';
import App from './App.tsx';
import './index.css';

// Apply saved theme before first paint to avoid flashing
try {
  applyThemeToDocument(parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY)));
} catch {
  applyThemeToDocument('roland');
}

if ('serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      window.dispatchEvent(new Event('pwa-offline-ready'));
    },
    onRegisterError() {
      // Silently ignore SW registration errors in restricted preview iframes
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
