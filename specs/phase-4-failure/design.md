# Phase 4 — Failure system: Design

**Status:** Approved 2026-12-15
**Requirements:** [requirements.md](requirements.md) (approved 2026-12-15)
**Last updated:** 2026-12-15

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-15 | Initial draft | Phase 4 requirements approved |
| 2026-12-15 | Approved with open questions 1–5 as proposed; ADR-010 accepted. | Product owner |
| 2026-12-16 | §11 Inspector: the heat bar stays while an unplugged or open-circuit part cools (REQ-INS-011). | Product owner, after Phase 6 |
| 2026-12-15 | §9: new part ids skip damaged parts' ids (ids were reused after a delete, so a new part could inherit damage); the host delivers failure events from superseded snapshots too (`onFailures`); `resetDocument` bumps a generation that clears damage. | Found implementing T7 |
| 2026-12-15 | §6: turning damage back on re-arms warned parts; a still-overloaded part fails at once (REQ-FAIL-016). | Product owner, Phase 4 exit demo |
| 2026-12-15 | §11: damaged parts in the inspector show the damage as red status text with a one-line effect and a full-width Replace, not a boxed label beside the button. | Product owner, Phase 4 exit demo |
| 2026-12-15 | §9: Replace stops the simulation if it is running (REQ-FAIL-015). | Product owner, Phase 4 exit demo |
| 2026-12-15 | §11: limits move into the inspector's reading tiles (compact inspector, Phase 3 design §10); no separate Limits group. | Product owner, Phase 4 exit demo |
| 2026-12-15 | §11: Settings button shown on desktop too (it held only phone settings before). The bin lists Protection between Passive and Semiconductors. | Found in T12's full E2E run |
| 2026-12-15 | §7: breakdown current defined (1 mA at −bv); R8 and REQ-CMP-007 change instead of being unaffected. | T3 found the conflict; product owner chose to keep 5 V breakdown |

## 1. Overview

The engine gains a clock. `advance(dt)` moves sim time forward; for each part it turns the solved current or power into a *load* `s`, and integrates heat exactly between events (ADR-010):

```
dH/dt = (s − H) / τ          H(t) = s + (H₀ − s)·e^(−t/τ)          fails when H reaches 1, at t* = τ·ln((s − H₀)/(s − 1))
```

So a part at or below its rating (`s ≤ 1`) approaches but never reaches 1, a big overload fails almost at once, and heat decays back to 0 when the overload ends. Between events the circuit doesn't change (no capacitors until Phase 7a), so the engine solves once and jumps straight to the next event: the earliest failure, a battery-drain checkpoint, or the end of the step.

A failure changes the part's electrical model (open, or a battery with 20× internal resistance), records *damage* beside the document keyed by part id, and emits a *failure event* carrying the numbers the "What happened?" card needs. The worker owns the real-time loop; the store mirrors damage, queues cards, and plays sounds; part folders draw their own damaged looks.

```
worker clock ──advance(dt)──► engine ──► thermal ──► damage + events
                                │                        │
                                └── snapshot (simTime, heat, load, damage, events) ──► store ──► board, inspector, card, sound
```

## 2. Affected modules

| Module | Change | REQs |
|---|---|---|
| `src/catalog/define.ts` | `ratings`, `thermal`, `failure` on `PartDef`; `ratings` and `capacityMah` on variants | FAIL-001 |
| `src/catalog/junction.ts` | Reverse breakdown (`bv`) | FAIL-005 |
| `src/parts/*/def.ts` | Ratings and failure data for every part; battery capacity | FAIL-001, 004…009 |
| `src/parts/fuse/` (new) | def, model, visual, tests | FAIL-010, CMP-012 |
| `src/parts/*/visual.tsx` | Damaged and heated looks | FAIL-004, 007, 008, 010, 012 |
| `src/sim/thermal/` (new) | Load, heat integration, failure time, battery charge | FAIL-002, 009 |
| `src/sim/netlist/build.ts` | Leaves open-failed parts out; per-part parameter overrides | FAIL-004…010 |
| `src/sim/engine.ts`, `snapshot.ts` | `advance`, `reset`, damage map, damage setting, meter fuse; snapshot fields | SIM-018, FAIL-002…011, 016 |
| `src/worker/` | Protocol v3; `clock.ts` real-time loop; host replays damage | SIM-018, FAIL-019 |
| `src/circuit/commands.ts` | `replacePart` | FAIL-015 |
| `src/store/` | `damage`, `failures` queue, `simTime`, damage setting; Replace; Reset | FAIL-003, 014…016 |
| `src/render/` | Stress outline, smoke and flash effects | FAIL-004, 007, 017 |
| `src/ui/` | `FailureCard.tsx`, `failureText.ts`, inspector limits and heat bar, Replace in menus, Settings switch, meter `FUSE` | FAIL-011, 012, 014…016, INS-011 |
| `src/audio/failSounds.ts` (new) | Pop, crackle, snap, sizzle | FAIL-013 |
| `src/sim/reference/` | Failure checks in `sim:demo` | FAIL-018 |

## 3. Part data (`define.ts`) — REQ-FAIL-001

```ts
export interface Ratings {
  maxCurrent?: number;        // A, continuous (LEDs, diodes, batteries, switches, fuse)
  maxPower?: number;          // W, continuous (resistors)
  maxReverseVoltage?: number; // V, used as the junction's breakdown voltage (LEDs, diodes)
}
export interface FailureDef {
  kind: 'burned-out' | 'overheated' | 'blown';
  effect: 'open' | { scale: Readonly<Record<string, number>> };   // battery: { scale: { rInternal: 20 } }
  sound: 'pop' | 'crackle' | 'snap' | 'sizzle';
}
PartDef.ratings?: Ratings;                    // replaces the Phase 2 placeholder Record<string, number>
PartDef.thermal?: { tau: number };            // seconds; default 5
PartDef.failure?: FailureDef;                 // absent → rated but never fails (switches, buttons)
VariantDef.ratings?: Ratings;                 // merged over PartDef.ratings (fuse, battery packs)
```

| Part | Ratings | τ | Failure |
|---|---|---|---|
| LED (all colors) | 20 mA, reverse 5 V | 5 s | burned-out, open, pop |
| Diode 1N4001 | 1 A, reverse 50 V | 5 s | burned-out, open, pop |
| Resistor (all) | 0.25 W | 5 s | burned-out, open, crackle |
| Battery 9 V / AA×2 / AA×4 | 1 A / 2 A / 2 A; 500 / 2000 / 2000 mAh | 5 s | overheated, `rInternal` × 20, sizzle |
| Pushbutton / slide switch | 50 mA / 300 mA | — | none (rated only) |
| Fuse 100 / 250 / 500 mA | as named; 3 Ω / 1 Ω / 0.4 Ω | 0.5 s | blown, open, snap |
| Meter, amps mode | 400 mA, 0.1 Ω | 0.5 s | blown, open, snap |

The conformance test checks that every non-hidden part has ratings, that `failure.effect.scale` keys are real params, and that τ > 0.

## 4. Heat model (`src/sim/thermal/`, pure) — REQ-FAIL-002, 003

**Load.** For each included part: current-rated → `s = (|I| / Imax)²`; power-rated → `s = P / Pmax`; the largest if both apply. Squaring the current makes heat proportional to dissipated power for every part. Architecture §6 sketched `I/Imax`; with that, a 2× LED would take as long to fail as a 2× resistor runs hot at 4× the power. Reverse current through a broken-down junction counts like forward current, so a reverse failure needs no separate rule.

**Integration** (`advanceHeat(H₀, s, τ, dt) → { H, failAt? }`): the closed form above; `failAt` is set only when `s > 1`, `H₀ < 1` and `t* ≤ dt`.

**Why these numbers meet the requirements** (τ = 5 s unless stated; currents from the Phase 2 models):

| Case | s | Result | Requirement |
|---|---|---|---|
| 470 Ω LED on 9 V, 14.9 mA | 0.55 | H → 0.55, never fails | FAIL-002 (10 min) |
| No resistor, LED ≈ 2.0 A | ≈ 9,700 | fails at 0.5 ms | FAIL-002 (< 1 s) |
| LED at 40 mA | 4 | H(0.5 s) = 0.38; fails at 1.44 s | FAIL-002 (survive 0.5 s, fail < 60 s) |
| Cooling from 1 at no load | 0 | below 0.01 after 23 s | FAIL-002 (< 30 s) |
| Diode across 9 V, ≈ 5.2 A | 27 | fails at 0.19 s | FAIL-006 (< 5 s) |
| Diode through 10 Ω, 0.71 A | 0.50 | never | FAIL-006 |
| 100 Ω across 9 V, 0.79 W | 3.1 | fails at 1.9 s | FAIL-007 (< 30 s) |
| Wire across 9 V, 6 A | 36 | battery fails at 0.14 s | FAIL-008 (< 10 s) |
| 250 mA fuse + short, 3.6 A | 207 | blows at 2.4 ms; battery H = 0.006 | FAIL-010 (< 0.1 s, battery safe) |
| Fuse at 2× | 4 | blows at 0.14 s | FAIL-010 (< 5 s) |
| Ammeter across 9 V, 5.6 A | 198 | meter fuse at 2.5 ms | FAIL-011 (< 0.1 s) |

**Stop and Reset.** Heat is only integrated in `advance`, so stopping freezes it. `engine.reset()` sets sim time and every heat to 0, refills batteries, and keeps damage (REQ-FAIL-003).

**Damage off** (REQ-FAIL-016). Heat integrates the same way but crossing 1 doesn't damage the part: the engine emits a failure event with `wouldHave: true`, once per overload episode (re-armed when H falls below 0.5), and the part keeps its healthy model.

## 5. Battery charge — REQ-FAIL-009

Each battery tracks charge `q` (coulombs, full = mAh × 3.6). While running, `q` falls by `|I|·dt`. Open-circuit voltage is `V₀·g(soc)` with `g = 0.9 + 0.1·soc` above 10% charge and linear down to 0 V at empty (a gentle sag, then a fast drop). Voltage is applied as a parameter override (`voltage`), so it takes a netlist rebuild; the engine adds a checkpoint event whenever charge would cross the next whole percent, and at least once per simulated second while a battery is discharging. Example: 100 mA for 30 min = 50 mAh = 10% of a 9 V battery (90% ± 1% after accumulating per-checkpoint steps). The inspector shows charge as a percentage. Reset refills.

## 6. Engine (`src/sim/engine.ts`) — REQ-SIM-018, FAIL-002…011, 016

```ts
interface Engine {
  // Phase 2–3: load, setInput, setPowered, setMeter, solve
  advance(dt: number): SimSnapshot;          // dt ≥ 0, seconds of sim time
  reset(): SimSnapshot;
  setDamageEnabled(on: boolean): void;
  setDamage(damage: Record<PartId, Damage>): void;   // replace the map (worker restart, new document)
  replaceMeterFuse(): void;
}
interface Damage { kind: 'burned-out' | 'overheated' | 'blown'; at: number }
```

**`advance(dt)`**:
```
remaining = dt
while remaining > 0:
    if dirty: solve()                       (doc, input, damage or charge changed)
    loads ← per part from the solution      (meter-current included when in A mode)
    next ← min(remaining, earliest failAt over parts, next charge checkpoint)
    for each part: H ← advanceHeat(H, s, τ, next); peak tracking
    drain batteries by |I|·next
    simTime += next; remaining −= next
    for each part whose failAt == next (ties in part-id order):
        damage on → record Damage, swap model (open: leave out of netlist; scale: param override), dirty
        emit FailureEvent
```
A failure that opens one part changes the others' loads, so the loop re-solves before continuing. The loop is bounded: at most one failure per part, and charge checkpoints are at most 100 per battery plus one per simulated second; a guard caps a single `advance` at 10,000 iterations and logs a `not-converged`-style diagnostic if it's ever hit.

**Damage map.** Kept across `load()` for every id, so undo/redo never repairs a part (ADR-010). Open-failed parts are left out of the netlist (`buildNetlist(doc, catalog, { omit, overrides })`), which also updates the bridges and dead-end ties (Phase 2 §7). Their reading has `included: true`, zero currents and the `damage` field.

**Meter fuse.** The `meter-current` part's thermal state is keyed `__meter`. When it blows, A-mode readings report `state: 'fuse'` until `replaceMeterFuse()`. V, Ω and continuity are unaffected.

**Snapshot additions:**
```ts
SimSnapshot.simTime: number;
SimSnapshot.events: FailureEvent[];            // since the previous snapshot
PartReading.heat: number;                      // 0…1+ (damage off can exceed 1)
PartReading.load: number;                      // s
PartReading.damage?: Damage;
PartReading.outputs.charge?: number;           // batteries, 0…1
MeterReading.state: … | 'fuse';

interface FailureEvent {
  partId: PartId;                              // '__meter' for the meter fuse
  kind: Damage['kind'];
  cause: 'overcurrent' | 'reverse-breakdown' | 'overpower';
  at: number;                                  // sim time
  wouldHave: boolean;                          // damage off
  quantity: 'current' | 'power';
  peak: number; rating: number;                // peak load value and its rating
  overloadSeconds: number;                     // time since s last rose above 1
  partVoltage: number;                         // across the part at the peak
  source?: { emf: number; rInternal: number }; // the island's first source, for the card's arithmetic
}
```

**Turning damage back on** (`setDamageEnabled(true)`): the warned set is cleared, so every part is armed again. A part whose heat is past 1 and whose load is still above its limit fails at the next `advance`, at that time. A part past 1 whose load is now within its limit has its heat set just below 1 and cools without failing.

## 7. Junction breakdown (`junction.ts`) — REQ-FAIL-005

`JunctionParams.bv?`: for `v < −bv`, add a reverse exponential `−I_BV·e^(−(v + bv)/nVt)` with I_BV = 1 mA (1 mA flows at exactly −bv) and the same `pnjlim`-style limiting mirrored about −bv. LED: bv = 5 V; 1N4001: 50 V. Unit tests: a backwards LED in 9 V → 470 Ω → LED settles at ≈ 8.2 mA reverse (s = 0.17, never fails); straight across 9 V it fails in under 1 s with cause `reverse-breakdown`. Reference circuit R8 (the same backwards LED) changes from "< 1 µA" to ≈ 8.2 mA, and REQ-CMP-007's blocking check moves from −5 V to −4 V (Phase 2 changelogs).

## 8. Worker (`src/worker/`) — REQ-SIM-018, FAIL-019

**Protocol v3:** new messages `reset`, `setDamageEnabled { on }`, `setDamage { damage }`, `replaceMeterFuse`. Each bumps the revision; the host replays the damage setting and the damage map after a restart (heat and sim time restart from 0 — acceptable, and announced by the existing "simulation restarted" notice).

**Clock** (`clock.ts`, testable with injected timers): while powered, every 50 ms it calls `advance(min(elapsed, 0.25))` and posts the snapshot if it has events, if any heat moved by more than 0.005, or if 250 ms passed since the last post. Stopping cancels the timer. Load, input and meter messages still reply immediately with a fresh solve.

**Host:** collects `Damage` from failure events into its replay map; `setDamage({})` is sent when a different document is loaded (`resetDocument`).

## 9. Commands and store — REQ-FAIL-003, 014…016

- **`replacePart(doc, id)`** (pure, `commands.ts`): a new `PlacedPart` with the next id, same `defId`, label, rotation, pin holes and body. One history entry. Errors: `unknown-part`.
- **`simBridge`** gains `damage` (Record<PartId, Damage>, from events), `failures` (the card queue, newest first, each entry the event plus the part's label and name at the time), `simTime`, `damageEnabled` (persisted at `bbl.damage.enabled`), `replaceMeterFuse()`. `reset()` also calls `host.reset()`. Loading a new document clears `damage` and `failures`.
- **Replace** (`appStore.replacePart`): stops the simulation if it is running, then commits `replacePart` and drops the part's cards. The player fixes the circuit and presses Run again.
- **Ids:** placing and Replace take a new id that is neither in the document nor in the damage map, so a deleted damaged part's id is never reused (undo can still bring that part back, still damaged).
- **`editor.replace(id)`** commits `replacePart` and drops that part's cards from the queue. Undo brings back the old id, whose damage is still in the map.
- **Accessible names** (REQ-FAIL-012): the board's part label text appends ", damaged" when `damage[id]` exists.

## 10. Board rendering — REQ-FAIL-004, 007, 008, 010, 012, 017

- **Visual props:** each part's `visual.tsx` receives `heat`, `load` and `damage` alongside `reading`. Part looks:
  - LED: brightness above 1 drawn as a larger, whiter glow (approaching failure looks brighter); damaged: dark grey lens with a scorch mark.
  - Resistor: body tint from beige to orange-red as heat rises above 0.3; damaged: charred black band across the body.
  - Battery: heat shimmer (an animated SVG turbulence filter) while load > 1; damaged: scorched case.
  - Fuse: clear glass with a wire; blown: blackened glass, wire with a gap.
- **Stress outline** (REQ-FAIL-017, renderer-owned, no part code): while `load > 1`, a pulsing outline around the part's bounding box, amber below heat 0.5 and red above. `prefers-reduced-motion` turns the pulse off.
- **Effects** (`src/render/effects.tsx`, ADR-001 overlay): on a failure event, a 150 ms white flash at the part plus a 1.5 s smoke puff (a few drifting, fading circles). Reduced motion: smoke shown as a static grey cloud for 1 s.

## 11. UI — REQ-FAIL-011, 014…016, INS-011

**"What happened?" card** (`FailureCard.tsx`): a floating card at the top of the board area on wide screens, a bottom sheet on phones. Heading "What happened?", then the text from `failureText.ts`, then **Replace** and **Close**. One card shows at a time with a "1 of 3" counter when several are queued. `role="alertdialog"` is avoided so the card doesn't steal focus while the player works: it's a labelled region announced through the polite live region, and `F6`/a header badge moves focus to it.

**`failureText.ts`** (pure, tested; no part-specific imports — it works from the event's cause and numbers):
- Headline: "LED1 burned out." / "B1 overheated." / "The fuse F1 blew." / with damage off: "LED1 would have burned out."
- Numbers: "About 2.0 A flowed through it — 99 times its 20 mA limit — for 0.5 ms."
- Cause and fix, by case:
  - **No current limit** (overcurrent on an LED or diode and `(emf − partVoltage)/I − rInternal < 20 Ω`): "Nothing but the battery's own 1.5 Ω limited the current: (9 V − 2.0 V) ÷ 3.5 Ω ≈ 2.0 A. Add a resistor in series: 470 Ω gives about 15 mA." The suggested value is the nearest stocked resistor at or above `(emf − Vf)/15 mA`.
  - **Too small a resistor:** the same arithmetic with the actual series resistance, and the resistor that would give ≤ 15 mA.
  - **Reverse breakdown:** "It was connected backwards across 9 V, more than its 5 V reverse limit, so it broke down and conducted. Turn it around (Flip), and add a resistor."
  - **Resistor over power:** "P = V²/R = (8.9 V)² ÷ 100 Ω ≈ 0.79 W, three times its 0.25 W rating. Use a bigger resistance, or one rated for more power."
  - **Battery short:** "Its terminals were connected with almost no resistance, so about 6 A flowed: 9 V ÷ 1.5 Ω. Batteries get hot and can be damaged. Remove the short."
  - **Fuse blew:** "About 3.6 A flowed — 14 times its 250 mA rating. The fuse did its job: it opened before anything else was damaged. Find the short, then replace the fuse."
  - **Meter fuse:** "The meter was in amps mode with its probes across the battery. In amps mode the meter is almost a wire, so it shorted the battery. To measure current, put the meter in series: break the circuit and bridge the gap with the probes."
- Numbers are formatted with `si(…, { digits: 2 })` so the card reads like speech; tests compare them with hand calculations (REQ-FAIL-014).

**Inspector** (REQ-INS-011): running, each rated quantity sits in its reading tile (Phase 3 design §10): the value, then "of 20 mA" and a thin bar filled to the fraction of the limit, amber from 80% and red above 100%. Reverse voltage shows in the voltage tile when the part is reversed. Below the tiles, a `<meter>` heat bar labelled "Heat". Running but not plugged in or not in a complete circuit, the rating tiles show as when stopped, and the heat bar stays under them while the part's heat is above 0 (it cools there, REQ-FAIL-002). Stopped: rating tiles, "Max current" over "20 mA" and "Max reverse" over "5 V". Damaged: the damage kind ("Burned out", "Overheated", "Blown") in red on the second row where the state goes, a muted line saying what it does to the circuit (from the part's failure effect: open, "It no longer conducts, so the circuit is open here."; scaled, "It still works, but not as well as before."), and a full-width **Replace** button, instead of live values. Batteries also show "Charge 97%".

**Replace** also appears in the context menu and the phone selection bar when the selected part is damaged.

**Meter:** `FUSE` on the display in amps mode when blown, with a **Replace fuse** button under it.

**Settings:** a "Permanent damage" switch, on by default, with the hint "Off: parts heat and warn but never break." The Settings button is shown at every width (it was phone-only), since this switch has no other home on desktop.

## 12. Sound (`src/audio/failSounds.ts`) — REQ-FAIL-013

Synthesized with Web Audio, like the continuity beep: pop (short noise burst with a pitch drop), crackle (a few random clicks over 300 ms), snap (one sharp click), sizzle (filtered noise, looped while any battery's load is above 1, faded out when it drops). One sound per failure event; muted by the shared mute setting. The kind-to-sound mapping comes from `FailureDef.sound`, so the audio module knows nothing about parts.

## 13. Error handling

- Thermal maths is guarded: `s` is finite (snapshot readings are already finite-checked), τ > 0 by conformance, and `ln` arguments are checked; any non-finite heat is treated as 0 with a diagnostic.
- A `not-converged` solve during `advance` keeps the previous loads for that interval rather than integrating garbage.
- Unknown or stale part ids in `setDamage` are kept (a later undo may bring the part back) but ignored by the solve.

## 14. Test strategy

| REQ ID | Level | Test file |
|---|---|---|
| SIM-018 | Unit (engine, fake time); unit (clock, fake timers) | `src/sim/engine.test.ts`, `src/worker/clock.test.ts` |
| FAIL-001 | Conformance | `src/catalog/conformance.test.ts` |
| FAIL-002 | Unit + property (time to fail strictly decreases with s) | `src/sim/thermal/heat.test.ts` |
| FAIL-002…010 (each failure mode) | Unit from documents, one test per row of the §4 table | `src/sim/thermal/failures.test.ts` |
| FAIL-003 | Unit | `src/sim/engine.test.ts` |
| FAIL-005 | Unit | `src/catalog/junction.test.ts`, `failures.test.ts` |
| FAIL-009 | Unit | `src/sim/thermal/charge.test.ts` |
| FAIL-010, CMP-012 | Part tests, conformance | `src/parts/fuse/fuse.test.ts` |
| FAIL-011 | Unit, E2E | `src/sim/instruments/meter.test.ts`, `tests/e2e/meter.spec.ts` |
| FAIL-012, 017 | Visual unit (rendered SVG has the damage markers) | `src/parts/*/visual.test.tsx`, `src/render/stress.test.tsx` |
| FAIL-013 | Unit (mock AudioContext) | `src/audio/failSounds.test.ts` |
| FAIL-014 | Unit (text and numbers vs hand calculations); E2E | `src/ui/failureText.test.ts`, `tests/e2e/failure.spec.ts` |
| FAIL-015 | Unit (commands, store undo); E2E | `src/circuit/commands.test.ts`, `src/store/simBridge.test.ts`, `failure.spec.ts` |
| FAIL-016 | Unit, E2E | `src/sim/engine.test.ts`, `failure.spec.ts` |
| INS-011 | Unit (`limitText`), E2E | `src/ui/format.test.ts`, `tests/e2e/inspector.spec.ts` |
| FAIL-018 | Demo | `sim:demo` failure checks |
| FAIL-019 | Benchmark-style unit (skipped with a note on CI as for SIM-013) | `src/sim/perf.test.ts` |

E2E (`failure.spec.ts`, desktop and mobile-touch): LED without a resistor burns, the card shows the numbers, Replace brings it back and Undo shows it damaged again; a shorted battery shows the warning and then the card; with damage off the LED keeps lighting and the card says "would have".

## 15. Open questions (proposed answers in **bold**)
1. **Load from current is squared** (heat ∝ power) rather than architecture §6's linear `I/Imax`. **Yes** — it's the physics, and the calibration table above depends on it; architecture §6 gets a one-line update.
2. **τ = 5 s** for LEDs, diodes, resistors and batteries; **0.5 s** for fuses and the meter fuse. **Yes**; tunable later without requirement changes.
3. **Replace gives the part a new id** (ADR-010), keeping its label. **Yes.**
4. **The card doesn't take focus** (a polite announcement plus a badge and F6), so a failure never interrupts what the player is doing. **Yes.**
5. **Requirements wording:** the "Out of scope" note said damage would live in the document so Phase 6 saves it for free. Architecture §4.3 and ADR-010 keep it beside the document instead; Phase 6 decides whether saves include it. **Update that note** (wording only, no requirement changes).
