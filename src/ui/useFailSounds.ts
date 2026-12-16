/** Plays failure sounds from the store (REQ-FAIL-013; Phase 4 design §12). */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { createFailSounds, webAudioFailSynth, type FailSound } from '../audio/failSounds.ts';
import { METER_PART_ID } from '../sim/instruments/meter.ts';
import type { AppStore } from '../store/appStore.ts';

export function useFailSounds(store: AppStore) {
  const sounds = useMemo(
    () =>
      createFailSounds({
        synth: webAudioFailSynth,
        muted: () => store.muted.value,
        unlocked: () => store.gestured.value,
      }),
    [store],
  );
  const soundOf = (defId: string): FailSound | undefined => {
    const e = store.catalog.variant(defId);
    return e.ok ? e.value.def.failure?.sound : undefined;
  };

  // One sound per new failure (would-have warnings stay quiet).
  const seen = useRef(new Set<number>());
  const cards = store.sim.failures.value;
  useEffect(() => {
    const play: FailSound[] = [];
    for (const c of cards) {
      if (seen.current.has(c.key)) continue;
      seen.current.add(c.key);
      if (c.event.wouldHave) continue;
      const s = c.event.partId === METER_PART_ID ? soundOf('meter-current') : soundOf(c.defId);
      if (s) play.push(s);
    }
    if (play.length > 0) sounds.failed(play);
  });

  // Sizzle while a part whose failure sound is a sizzle (batteries) is overloaded.
  const running = store.sim.running.value;
  const snap = store.sim.snapshot.value;
  const damage = store.sim.damage.value;
  const parts = store.editor.doc.value.parts;
  let sizzle = false;
  if (running && snap)
    for (const [id, r] of Object.entries(snap.parts)) {
      const placed = parts[id];
      if (placed && (r.load ?? 0) > 1 && !damage[id] && soundOf(placed.defId) === 'sizzle')
        sizzle = true;
    }
  useEffect(() => sounds.setSizzle(sizzle), [sounds, sizzle, store.muted.value]);
  useEffect(() => () => sounds.setSizzle(false), [sounds]);
}
