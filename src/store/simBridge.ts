/**
 * Connects the committed document, run state, inputs and meter to the simulation host
 * (Phase 3 design §6; REQ-INS-001…004). Drag previews are never sent.
 */
import { batch, computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import type { Catalog } from '../catalog/index.ts';
import type { CircuitDocument, InputValue, PartId } from '../circuit/document.ts';
import type { MeterConfig } from '../sim/instruments/meter.ts';
import type { ScopeConfig } from '../sim/instruments/scope.ts';
import type { Damage, FailureEvent, SimSnapshot } from '../sim/snapshot.ts';
import type { SimHost } from '../worker/host.ts';

export type InputState = Readonly<Record<PartId, Readonly<Record<string, InputValue>>>>;

/** A queued "What happened?" card (Phase 4 design §9, §11). */
export interface FailureCard {
  /** Unique per card. */
  key: number;
  event: FailureEvent;
  /** The part's label and kind name when it failed ('' for the meter). */
  label: string;
  name: string;
  defId: string;
}

export function createSimBridge(opts: {
  catalog: Catalog;
  host: SimHost;
  doc: ReadonlySignal<CircuitDocument>;
  meter: ReadonlySignal<MeterConfig>;
  say: (text: string) => void;
  /** Changes when a different document is loaded (clears damage). */
  generation?: ReadonlySignal<number>;
  damageEnabled?: boolean;
  /** The oscilloscope's settings for the worker; null or absent: off (Phase 7a T14). */
  scope?: ReadonlySignal<ScopeConfig | null>;
}) {
  const { catalog, host, doc, meter, say } = opts;
  /** Permanent damage by part id, beside the document (ADR-010). */
  const damage = signal<Readonly<Record<PartId, Damage>>>({});
  /** Cards waiting to be read, newest first (REQ-FAIL-014). */
  const failures = signal<readonly FailureCard[]>([]);
  const damageEnabled = signal(opts.damageEnabled ?? true);
  let cardKey = 0;
  const running = signal(false);
  /** Paused: power on, sim time frozen (REQ-INS-019). */
  const paused = signal(false);
  /** Sim speed (REQ-INS-020), kept until the app reloads. */
  const speed = signal(1);
  /** Step size for Step, s: 0.001, 0.01 or 0.1 (REQ-INS-019). */
  const stepSize = signal(0.01);
  const inputs = signal<InputState>({});
  /** Latest good snapshot (a not-converged one keeps the previous results visible). */
  const snapshot = signal<SimSnapshot | null>(null);
  const converged = signal(true);

  host.onSnapshot((s) => {
    batch(() => {
      if (s.status === 'not-converged') {
        if (converged.value && running.value) {
          say("The simulation couldn't settle on an answer; showing the last good results.");
        }
        converged.value = false;
        // Keep the old part readings but take the fresh meter reading if any.
        if (snapshot.value)
          snapshot.value = {
            ...snapshot.value,
            revision: s.revision,
            ...(s.meter ? { meter: s.meter } : {}),
          };
        else snapshot.value = s;
        return;
      }
      converged.value = true;
      snapshot.value = s;
    });
  });
  host.onFailures((events) => {
    batch(() => {
      const d = { ...damage.value };
      const cards: FailureCard[] = [];
      for (const event of events) {
        if (!event.wouldHave && !event.partId.startsWith('__'))
          d[event.partId] = { kind: event.kind, at: event.at };
        const placed = doc.peek().parts[event.partId];
        const entry = placed ? catalog.variant(placed.defId) : null;
        cards.push({
          key: ++cardKey,
          event,
          label: placed?.label ?? '',
          name: entry?.ok ? entry.value.def.name : 'Multimeter',
          defId: placed?.defId ?? '',
        });
      }
      damage.value = d;
      failures.value = [...cards.reverse(), ...failures.value];
    });
  });
  host.onEvent((e) => {
    if (e.type === 'worker-restarted') say('The simulation restarted.');
  });

  /** Default value of every input of a part. */
  const defaultsFor = (defId: string): Record<string, InputValue> => {
    const e = catalog.variant(defId);
    const out: Record<string, InputValue> = {};
    if (e.ok) for (const i of e.value.def.inputs ?? []) out[i.key] = i.default;
    return out;
  };

  // Order matters only for the first run: power, then meter, then the document.
  let generationSeen = opts.generation?.peek();
  const disposers = [
    effect(() => {
      host.setPowered(running.value);
    }),
    effect(() => {
      host.setPaused(paused.value);
    }),
    effect(() => {
      host.setSpeed(speed.value);
    }),
    effect(() => {
      host.setDamageEnabled(damageEnabled.value);
    }),
    ...(opts.scope
      ? [
          effect(() => {
            host.setScope(opts.scope?.value ?? null);
          }),
        ]
      : []),
    effect(() => {
      // A different document: its parts start undamaged.
      const g = opts.generation?.value;
      if (g === generationSeen) return;
      generationSeen = g;
      batch(() => {
        damage.value = {};
        failures.value = [];
      });
      host.setDamage({});
    }),
    effect(() => {
      const m = meter.value;
      host.setMeter(m.mode === 'off' ? null : { mode: m.mode, red: m.red, black: m.black });
    }),
    effect(() => {
      const d = doc.value;
      host.load(d);
      // Inputs of deleted parts are forgotten.
      const current = inputs.peek();
      const kept = Object.fromEntries(Object.entries(current).filter(([id]) => d.parts[id]));
      if (Object.keys(kept).length !== Object.keys(current).length) inputs.value = kept;
    }),
  ];

  return {
    running,
    paused,
    speed,
    stepSize,
    /** Chosen speed and the ratio achieved; null when not running (REQ-SIM-023). */
    pace: computed(() => (running.value ? (snapshot.value?.pace ?? null) : null)),
    inputs,
    snapshot,
    converged,
    damage,
    failures,
    damageEnabled,
    /** Sim time in seconds (REQ-SIM-018). */
    simTime: computed(() => snapshot.value?.simTime ?? 0),
    /** Close the card on top (the newest). */
    dismissFailure() {
      failures.value = failures.value.slice(1);
    },
    /** Drop the cards about a part (it was replaced). */
    dropFailures(partId: PartId) {
      failures.value = failures.value.filter((f) => f.event.partId !== partId);
    },
    setDamageEnabled(on: boolean) {
      damageEnabled.value = on;
    },
    replaceMeterFuse() {
      failures.value = failures.value.filter((f) => !f.event.partId.startsWith('__'));
      host.replaceMeterFuse();
    },

    setRunning(on: boolean) {
      batch(() => {
        running.value = on;
        // Stop ends a pause: the next Run runs (REQ-INS-019, open question 2).
        if (!on) paused.value = false;
      });
    },
    toggleRunning() {
      batch(() => {
        running.value = !running.value;
        if (!running.value) paused.value = false;
      });
    },
    /** Freezes sim time; only while running (REQ-INS-019). */
    pause() {
      if (running.value) paused.value = true;
    },
    resume() {
      paused.value = false;
    },
    /** One Step of `stepSize` while paused (REQ-INS-019). */
    step() {
      if (running.value && paused.value) host.step(stepSize.value);
    },
    setSpeed(next: number) {
      speed.value = Math.min(10, Math.max(0.01, next));
    },
    setStepSize(next: 0.001 | 0.01 | 0.1) {
      stepSize.value = next;
    },
    /** Input value as the board should show it (default when never set). */
    inputOf(partId: PartId, key: string): InputValue | undefined {
      const set = inputs.value[partId]?.[key];
      if (set !== undefined) return set;
      const p = doc.value.parts[partId];
      return p ? defaultsFor(p.defId)[key] : undefined;
    },
    setInput(partId: PartId, key: string, value: InputValue) {
      if (!doc.value.parts[partId]) return;
      inputs.value = { ...inputs.value, [partId]: { ...inputs.value[partId], [key]: value } };
      host.setInput(partId, key, value);
    },
    /** Replaces every switch state at once: a loaded circuit's (REQ-SAVE-001). */
    setInputs(next: InputState) {
      const d = doc.peek();
      const kept: Record<PartId, Readonly<Record<string, InputValue>>> = {};
      for (const [id, values] of Object.entries(next)) if (d.parts[id]) kept[id] = { ...values };
      inputs.value = kept;
      // Every input is sent, defaults included, so nothing from the last document lingers.
      for (const p of Object.values(d.parts)) {
        const values = { ...defaultsFor(p.defId), ...kept[p.id] };
        for (const [key, value] of Object.entries(values)) host.setInput(p.id, key, value);
      }
    },
    /** Stop, and put every switch and button back to its default (REQ-INS-002). */
    reset() {
      const touched = inputs.peek();
      // Power off first (the effects send it as this batch ends), then reset the engine: the
      // other way round, a clock tick between the two moved the reset engine on, e.g. charging
      // a capacitor for one more chunk after Reset (REQ-SIM-022; found in Phase 7a T16).
      batch(() => {
        running.value = false;
        paused.value = false;
        inputs.value = {};
      });
      host.reset();
      for (const [partId, values] of Object.entries(touched)) {
        const p = doc.peek().parts[partId];
        if (!p) continue;
        const defaults = defaultsFor(p.defId);
        for (const key of Object.keys(values)) {
          const v = defaults[key];
          if (v !== undefined) host.setInput(partId, key, v);
        }
      }
    },
    dispose() {
      disposers.forEach((d) => d());
      host.dispose();
    },
  };
}

export type SimBridge = ReturnType<typeof createSimBridge>;
