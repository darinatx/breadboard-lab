/**
 * Development-only page that drives the real simulation worker (REQ-SIM-014 E2E).
 * Served by the dev server at /dev/sim-harness.html; not part of the production build.
 */
import type { InputValue } from '../src/circuit/document.ts';
import { REFERENCE_CIRCUITS } from '../src/sim/reference/circuits.ts';
import type { SimSnapshot } from '../src/sim/snapshot.ts';
import { createSimHost, spawnSimWorker, type HostEvent } from '../src/worker/host.ts';

const host = createSimHost(spawnSimWorker);
const events: HostEvent[] = [];
host.onEvent((e) => events.push(e));

function next(): Promise<SimSnapshot> {
  return new Promise((resolve) => {
    const off = host.onSnapshot((s) => {
      off();
      resolve(s);
    });
  });
}

const harness = {
  circuits: REFERENCE_CIRCUITS.map((c) => c.id),
  load(id: string): Promise<SimSnapshot> {
    const c = REFERENCE_CIRCUITS.find((x) => x.id === id);
    if (!c) return Promise.reject(new Error(`unknown circuit ${id}`));
    const p = next();
    host.load(c.doc);
    return p;
  },
  setInput(partId: string, key: string, value: InputValue): Promise<SimSnapshot> {
    const p = next();
    host.setInput(partId, key, value);
    return p;
  },
  events: () => events.slice(),
};

declare global {
  interface Window {
    simHarness: typeof harness;
  }
}
window.simHarness = harness;
const status = document.querySelector('[data-testid="harness-status"]');
if (status) status.textContent = 'Ready';
