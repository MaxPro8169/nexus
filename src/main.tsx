import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import 'katex/dist/katex.min.css';
import './index.css';
import App from './App';

registerSW({ immediate: true });
// Speicher nicht vom Browser aufräumen lassen (wichtig für Offline-Daten)
navigator.storage?.persist?.().catch(() => {});

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
