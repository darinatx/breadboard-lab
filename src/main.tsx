import { render } from 'preact';
import { createAppStore } from './store/appStore.ts';
import { App } from './ui/App.tsx';
import { createSimHost, spawnSimWorker } from './worker/host.ts';
import './ui/app.css';

function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const store = createAppStore(safeStorage(), { host: createSimHost(spawnSimWorker) });
// Test hook: E2E specs read and drive the store through this (no production UI uses it).
(window as unknown as { __bbl?: unknown }).__bbl = store;
if (window.matchMedia?.('(pointer: coarse)').matches) store.setDetectedInput('touch');
store.layout.value = window.innerWidth <= 599 ? 'phone' : 'wide';

const root = document.getElementById('app');
if (root) render(<App store={store} />, root);
