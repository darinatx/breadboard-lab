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
// Write a pending Sandbox save before the page goes away (Phase 6 design §5.1).
window.addEventListener('pagehide', () => store.circuits.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') store.circuits.flush();
});
if (window.matchMedia?.('(pointer: coarse)').matches) store.setDetectedInput('touch');
store.layout.value = window.innerWidth <= 599 ? 'phone' : 'wide';

const root = document.getElementById('app');
if (root) render(<App store={store} />, root);
// A shared circuit link: ask to open it, then drop the hash so a reload doesn't ask again
// (REQ-SAVE-008).
const openLink = () =>
  void store.openLink(location.hash).then((was) => {
    if (was) history.replaceState(null, '', location.pathname + location.search);
  });
openLink();
// A link pasted into a tab that already has the app open changes only the hash.
window.addEventListener('hashchange', openLink);
