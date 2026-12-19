# Phase 7a — Transient analysis, passives & sensors: Design

**Status:** Approved 2026-12-16, with open questions 1–5 as proposed.
**Requirements:** [requirements.md](requirements.md)
**Last updated:** 2026-12-19

## Changelog
| Date | Change | Reason |
|---|---|---|
| 2026-12-16 | Initial draft | Requirements approved 2026-12-16 |
| 2026-12-16 | §5.6: frequency crossings are taken at the sample that crosses (samples are held, ADR-017) rather than interpolated: exact for DC edges, within one step on the stepped path. The raw stream keeps change points only (up to 50 000); when it no longer reaches back to the screen's left edge, crossings come from the column averages. Trigger hysteresis is 2% of the range seen on the source channel (the screen's V/div lives on the main thread). | Found in T9 |
| 2026-12-16 | §5.2, §5.3: floor 10 µs; capacitors with τᵢ < 100 µs are stiff and always use `be`; h comes from the others' τmin / 200. `chooseStep` returns the stiff set; `SolveOptions.stiff` stamps those devices with `be`. | Follows the REQ-SIM-020 change (found in T6) |
| 2026-12-16 | Approved with open questions 1–5 as proposed: ideal scope probes; one Instruments sheet on phones; Pause and Time in the phone Run group (Step in the Time menu); REQ-SIM-024 tuning to Phase 9 if the bench misses; 1 ms thermal windows. UI guideline additions approved and applied; ADR-016 and ADR-017 accepted. | Product owner |
| 2026-12-16 | §5.3 Solver speed, §8 Q4: the T11 bench missed REQ-SIM-024 (about 21 µs a step against 8 µs; two factorizations a step). The product owner chose to tune now instead of in Phase 9: chord Newton keeps the factorization for nonlinear circuits on the stepped path, a step may finish after one iteration, and iterations allocate nothing. Convergence rules are unchanged. | T11 bench; product owner, 2026-12-16 |
| 2026-12-16 | §5.3 Solver speed, refined in implementation: chord solves for the correction from the residual (direct solves with an old LU don't converge); the heat-window `hold` solve gets the last step as its guess and its own chord cache; the stamping is kept across steps and tracks the matrix pattern; kept factorizations use a minimum-degree order and index their nonzeros. Bench median about 410 ms (was about 2.1 s). | T11 implementation |
| 2026-12-16 | §2, §5.8, refined in T12: the slider display hints live on the number `InputDef` (`unit`, `words`, and `knob` for the input a part's board knob turns), not on `PartDef`. Part-specific card lines (a capacitor's charge, CV/CC, the USB cut-off) come from an optional `card` hook on the part's visual, so the inspector never names a part (ADR-006). `worker/host.ts`: a load re-sends inputs set before their part reached the worker, so an opened circuit's switch and slider settings take effect. | T12 implementation |
| 2026-12-16 | §2.1 Run group, §8 Q3: the Time menu absorbs controls as space shrinks. Phones: Pause, Step and Reset are Time-menu rows; the toolbar keeps seven buttons. Wide: Step moves in below 1100 px, Reset below 900 px, Pause below 700 px. | T13: the phone toolbar and the 600–870 px header didn't fit (measured); product owner, 2026-12-16 |
| 2026-12-17 | §2.1 Run group, §8 Q3: breakpoints re-measured on the fullest header. Labels under the icons up to 1899 px; the Sandbox's Damage, Repair all and Paste in the header from 1250 px; the Time menu takes Step below 970 px, Reset below 920 px, Pause below 870 px and a lesson's Repair all below 700 px. | T13: the fullest Sandbox header overflowed at 1100–1230 and 1700–1860 px; product owner, 2026-12-17 |
| 2026-12-17 | §2.1 Run group and Scope card: Scope joins the Build group, so every header cut-off moves up about 60 px (labels under the icons up to 1979 px; the back button arrow-only below 860 px; Damage, Repair all and Paste from 1310 px; Step, Reset and Pause into the Time menu below 1030, 980 and 930 px; a lesson's Repair all below 760 px). Below 700 px on wide screens Scope leaves the header and Meter opens an Instruments card (Meter / Scope), as on phones. Lessons don't show Scope until Phase 7a2. | T14: the Scope button overflowed the fullest Sandbox header at 1900 and 600 px; product owner, 2026-12-17 |
| 2026-12-17 | §5.9, refined in T15: pointing at a pinned card sets the pointed part as well as `editor.hoverItem`, as the Reading table does. `hoverItem` alone draws no outline while another part is selected, which is when pinned cards matter. | T15 implementation |
| 2026-12-18 | §2.1 Run group: the Time menu's Speed and Step size are each one Segmented control row instead of 7 and 3 menu rows; choosing leaves the menu open (arrow keys change them). | T17 exit review: the 13-row phone sheet covered all but the top ~100 px of the board while stepping; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2.1 Run group: the Time menu becomes one action row (Pause, Step with a step-size Value select beside it, Reset; only what the header lacks) and a Speed Slider row over the seven speeds, replacing the Speed and Step size Segmented rows. | T17 exit review: "I feel like this can be compressed a lot… Could speed be a slider? And next to step be a drop down for the step size?"; product owner, 2026-12-18, exit review (second pass) |
| 2026-12-18 | §2.1 Run group: the Time menu's Pause, Step and Reset carry the header's icons above their labels (the row still fits at 360 px; the phone sheet stays 135 px). | Exit review: "It's missing icons for pause, step, and reset."; product owner, 2026-12-18 |
| 2026-12-18 | §2 `render/viewport.ts`, `store/appStore.ts` (Phase 1 REQ-BB-011, Phase 4b REQ-UI-008): Fit frames the board and every part and wire drawn off it, by their drawn boxes (not a fixed box round a battery body), and keeps them at least `--space-2` from the zoom buttons at every layout; the minimum zoom follows the same fit. | T17 exit review: at 375 × 812 a bench supply on the top rails at column 3 sat against the zoom buttons (3 px; its body is wider than the box Fit allowed for); product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 `render/visual.ts`: `PartVisual.binIcon?(look)`, each part folder's own bin icon in the chosen variant; the eight new parts and the fuse get icons (they showed a grey square), and the six older icons move from `ui/PartIcon.tsx` into their folders. Variants gain `icon` text where the value is printed on the part (ceramic code, electrolytic capacitance, Zener code, pot value). | T17 exit review: every Phase 7a part and the fuse showed a grey placeholder in the bin; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 parts bin (`catalog/define.ts`, `ui/PartsBin.tsx`, `ui/binGroups.ts`, `ui/binFit.ts`): a `capacitor` category shown as a **Capacitors** group after Passive; `PartDef.binName?` gives the bin row a short name ("Ceramic", "Electrolytic"); a bin row that wouldn't end `--space-3` inside the panel is tight (name `--text-sm`, then value `--text-xs` with a tighter value button), measured before paint. | T17 exit review: at 1280 × 800 the Electrolytic capacitor row ran 54 px past the 240 px bin and the Ceramic capacitor row 5 px; one step smaller text alone left the electrolytic 28–49 px over; product owner chose the Capacitors group with the shrink rule; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 `catalog/define.ts`, `ui/Inspector.tsx`, `ui/groupRows.ts`, §3.1, §5.7: a number input may name the rating it sets (`rating: 'maxCurrent'`); the bench supply's current limit does. A card's limits, its stopped Max current tile, the Reading table's Load and the pin strip's percentage use `cardRatings` (the rated values with what the inputs set), so the supply's Current tile reads "of 10 mA" with a full amber bar in CC instead of "of 1 A". A value within 1 ppm over its limit reads amber, not red (the supply holds its limit to solver rounding, 10.000000000005 mA). The engine's heat keeps the rated 1 A (it never fails). The USB supply is unchanged: its rating is its 0.5 A cut-off. | T17 exit review: at 9 V with a 10 mA limit in CC, the Current tile read "10.0 mA of 1 A" with an almost empty bar; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 `ui/Inspector.tsx`, `ui/PinnedCards.tsx` (guidelines: Panel): the card head shows the full name; when it doesn't fit beside the label and the icon actions, it takes its own line under them (`ui/headFit.ts`, measured before paint). | T17 exit review: card heads read "PS1 Benc…" and "P1 10 kΩ …" at 1280 × 800; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 `ui/BottomSheet.tsx` (guidelines: Sheet; Phase 3 REQ-MOB-009): while the phone's selection bar shows, sheets sit on top of it at every height, their snaps measured from its top, and the pinned strip sits on top of the sheet. | T17 exit review: at 375 × 812 the inspector sheet's last row sat under the selection bar; product owner, 2026-12-18, exit review |
| 2026-12-18 | §5.8: the release is the range's native `change` event, added on the element, not Preact's `onChange` (with `preact/compat` loaded, `onChange` on an input became a second `input` listener, so every movement was sent and committed and the frame limit never applied). Keys and − / + still send at once. No change to what is sent. | Product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 Scope card (guidelines: Scope card): top to bottom the screen, then the probe chips as one compact line (CH1, CH2, Ground and the channel Switches, the reference hint under it), then the controls and readouts, on phones, in the Instruments card and on the wide card. The screen is 16:10 as specified (it drew at 5:4 because the SVG's own ratio set the height). The Instruments sheet's half snap on the Scope tab is raised just enough to show the whole screen where half the stage is too short, at most 0.75. | T17 exit review: at 375 × 812 the Scope tab at half height showed only the top ~100 px of the screen, so a switch on the board couldn't be flipped while watching the trace; product owner, 2026-12-18, exit review |
| 2026-12-18 | §2 `render/viewport.ts`, `store/appStore.ts`, Scope card (Phase 1 REQ-BB-011, REQ-BB-012, Phase 4b REQ-UI-008, REQ-INS-021): while the Scope card floats on the board area, its column is a keep-out for the board view, as the zoom buttons are. When the card would cover the scene, Fit, and opening the card on a home view, fit the scene into the area right of the card, shrinking only as much as that needs; a view zoomed in past the fit is kept, within the zoom limits. Closing the card: a home view goes back to the full fit; a navigated view stays. | Exit review: at 1280 × 800 an RC circuit in rows 3–14, probed at g12 and g6, was wholly under the card; product owner, 2026-12-18, exit review ("Fix both") |
| 2026-12-18 | §2 `render/viewport.ts`, `store/appStore.ts`, `render/layout.ts`, Scope card (Phase 1 REQ-BB-011, REQ-BB-012, Phase 4b REQ-UI-008, REQ-INS-005, REQ-INS-021): instrument cards no longer shrink the fit. Opening the Scope, Meter or Instruments card slides the board at its current scale just far enough that the circuit (parts, wires, probe clips, a lesson's marked holes) clears every open card; it zooms out only when the circuit can't fit beside them at the current scale, and never below Fit. Fit with a card open is Fit, slid. Closing a card slides an unmoved view back; a moved view stays. Zoom limits and the pan clamp don't depend on cards. Supersedes the row above on the Scope card's keep-out. | Exit review: the shrink made holes and parts too small (63 % at 1280 × 800, 51 % at 1024 × 768); product owner, 2026-12-18, exit review ("Slide, all cards") |
| 2026-12-18 | §2 `ui/PinnedCards.tsx`, `ui/pinFit.ts` (new), `ui/App.tsx`, §2.1 Pinned card, §5.9 (guidelines: Pinned card): on wide screens, when the column can't show the pinned cards in full under the inspector card, they collapse to one-line rows like the phone strip (live, Unpin kept, clicking opens the part, pointing outlines it). The inspector card is sized first and scrolls only if even the rows don't fit beside it; all cards or all rows; measured before paint from the card form. Phones unchanged. | T17 exit review: at 1280 × 800 with the Meter card open and R1 and C1 pinned, S1's card showed 149 of its 251 px and the pinned column 224 of 405 px, each scrolling on its own; product owner, 2026-12-18, exit review ("Collapse to rows") |
| 2026-12-18 | §2.1 Pinned card: the strip and row line (`pinLine`) show the live value of the rating nearest its limit with its percentage ("C1 · 8.99 V · 56%"); `LimitRow` and `Load` carry that `value`. | Product owner, 2026-12-18, exit review ("Match the %") |
| 2026-12-19 | Layouts fit DejaVu Sans, the widest common system font and the one CI's Linux runner draws `system-ui` in, with room to spare (guidelines §4). §2.1 Run group: header labels sit under the icons up to 2019 px (was 1979); from 600 to 699 px the header's side padding is `--space-1`, its tool buttons have no side padding (they keep their 44 px minimum) and the circuit menu button's right padding is `--space-2` (the Sandbox's name is down to its chevron there). The other cut-offs stay (1310, 1100, 1030, 980, 930, 860, 760, 700 px). Room is measured to the header's content edge (inside its side padding), in the fullest header, in DejaVu Sans: at least 10 px at every cut-off (the least: 10 px at 600, 15.75 px at 1310 and 27 px at 2020 px). §2 Parts bin: a row that doesn't fit even at level 2 takes two lines at full size (level 3), its value menu and count under the name. §2 Card head: the label and name, and the name and the icon actions, are `--space-1` apart (were `--space-2`), so "D1 Red LED" stays on one line beside four icon actions at 1280 × 800 in DejaVu Sans. | CI on PR #4 (ubuntu-latest, DejaVu Sans): the fullest Sandbox header overflowed by 1 px at 1980 px, the 1000 µF electrolytic's bin row ended 8.8 px inside (12 needed) and "Red LED" wrapped; product owner, 2026-12-19, CI fix: layouts fit DejaVu Sans with slack |

## 1. Overview
Today every device is stateless: `advance(dt)` solves one DC operating point per interval and integrates heat analytically between events. This phase adds **stateful devices** (ADR-016). A device may declare a `reactive` part (capacitors), which the engine integrates in fixed steps with companion models, or a `discrete` part (the USB port's cut-off), which the engine updates once per interval. The engine keeps every device's state in a map keyed by part id, beside heat and battery charge (ADR-010), so charge survives edits and is cleared by Reset. A circuit with no reactive device takes exactly today's path. A circuit with one takes a **stepped path**. It picks a step on a 1-2-5 grid from each capacitor's estimated time constant, uses backward Euler for two steps after any discontinuity and trapezoidal otherwise, reuses the LU factorization when the matrix hasn't changed, and updates heat once per 1 ms window. The worker clock gains speed, Pause and Step, and a time budget per tick: when the engine can't keep up it advances less sim time rather than skipping, and reports the actual ratio. The **oscilloscope** is a pure module in `src/sim/instruments/` (ADR-017). It records probe voltages at every solve as piecewise-constant samples, so DC circuits need no extra solves. It builds a 500-column min/max frame with trigger and readouts, and the snapshot carries that frame. Seven new part folders add the parts. Number inputs (sliders) extend `InputDef`, and part cards gain Slider rows. A pin on a part card keeps it on screen. Lessons are Phase 7a2.

## 2. Affected modules
| Module | Change | REQ IDs |
|---|---|---|
| `catalog/define.ts` | `InputDef` gains `type: 'number'` (min, max, step, unit, default). `Device` gains optional `reactive` and `discrete` hooks (§3.1). `Ratings` gains `maxWorkingVoltage`, `maxReverseWorkingVoltage`. `FailureDef.effect` gains `'model'`. Number inputs carry their display hints (`unit`, `words`) and `knob` (the input the part's board knob turns) | SIM-019, 022, CMP-013…020, FAIL-020…022, INS-025 |
| `sim/mna/dense.ts` | Split `solveDense` into `factorDense(sys) → Lu \| null` and `solveLu(lu, b)`; `solveDense` stays as a wrapper | SIM-024 |
| `sim/analysis/solve.ts` | `solveOperatingPoint` takes a `StepInfo` (method `dc` \| `hold` \| `open` \| `be` \| `trap`, `h`) and a state lookup, passes them to reactive stamps; starting guess option (previous step); LU cache for linear circuits; on the stepped path, chord Newton that keeps the factorization for nonlinear circuits too (§5.3) | SIM-019, 024 |
| `sim/analysis/timestep.ts` (new) | `chooseStep(net, …)`: Thevenin resistance seen by each capacitor, τ = R·C, stiff set τᵢ < 100 µs; step = grid-floor(τmin of the rest / 200) clamped to [10 µs, 100 µs] | SIM-020 |
| `sim/transient/stepper.ts` (new) | The stepped path: fixed steps with a time debt, BE start-up counter, commit, thermal windows, scope pushes | SIM-019, 021, 023 |
| `sim/engine.ts` | `state` map (per part, `Float64Array`); discontinuity counter; chooses DC or stepped path; `run(dt)` (no snapshot), `advance(dt)` = run + snapshot; `setScope`; reset/replace/delete clear state; voltage-rated loads; `'model'` failure effect with `Damage.detail` | SIM-019…023, FAIL-020…023, INS-021 |
| `sim/thermal/heat.ts` | `loadOf` adds `(V / maxWorkingVoltage)²` forward and `(V / maxReverseWorkingVoltage)²` reverse | FAIL-021, 022 |
| `sim/instruments/scope.ts` (new, pure) | Sample buffer, decimation, trigger, readouts, frame | INS-021…023 |
| `sim/snapshot.ts` | `step` (s), `scope?: ScopeFrame`, `pace?`; `FailureEvent.cause` adds `'overvoltage' \| 'reverse-polarity'`; `Damage.detail?` | SIM-020, 023, INS-021, FAIL-021, 022 |
| `worker/clock.ts` | Speed, Pause, Step, time budget per tick, pace ratio, posting every tick while transient or scope is on | SIM-023, INS-019, 020 |
| `worker/host.ts` | Replays v4 settings after a crash; a load re-sends inputs set before their part reached the worker | SIM-015, INS-025 |
| `worker/protocol.ts` | v4: `setPaused`, `step`, `setSpeed`, `setScope` | INS-019…021 |
| `parts/capacitor-ceramic/`, `capacitor-electrolytic/`, `potentiometer/`, `ldr/`, `thermistor/`, `zener/`, `bench-supply/`, `usb-supply/` (new) | def, model, visual, tests each (ADR-006) | CMP-013…020, FAIL-020…022 |
| `save/link.ts`, `save/format.ts` | Number inputs: validated against min/max (clamped, snapped to step); the link encodes them as a step index. No format version change (only new parts have number inputs) | INS-025 |
| `store/simBridge.ts` | `paused`, `speed`, `stepSize` signals; `pause()`, `resume()`, `step()`; scope config to the host; `pace` from snapshots | INS-019, 020 |
| `store/scope.ts` (new) | Scope panel state: open, channels (probe hole, on, V/div, offset), ground clip, time/div, trigger; `autoSet(frame)` | INS-021…023 |
| `store/pins.ts` (new) | Pinned part ids (2 wide, 1 phone), oldest replaced; dropped on delete or lesson exit | INS-024 |
| `interact/` | Probe drag generalized from the meter to any instrument probe; pot knob drag; arrow keys on a selected pot; Space = Run/Pause, `.` = Step | INS-019, 021, CMP-015 |
| `ui/RunControls` (`controls.tsx`) | Pause/Resume, Step, Time menu (speed, step size) | INS-019, 020 |
| `ui/Oscilloscope.tsx` (new) | Scope panel / sheet | INS-021…023 |
| `render/visual.ts`, `render/cardText.ts` (new) | `PartVisual.card?(reading, ctx)`: a part's own card lines (tiles, state, note), from the latest reading, running or stopped; shared capacitor text. `PartVisual.binIcon?(look)`: the part's 32 × 32 bin icon, drawn like its board body in the chosen variant's `swatch` and `icon` text (the resistor's bands, the LED's color, the battery's voltage, the ceramic's code "104", the electrolytic's "100µ", the Zener's "5V1", the pot's "10k"). Every part kind in the bin has one; `ui/PartIcon.tsx` only wraps it, with a neutral chip when a kind has none, so the UI names no part (ADR-006) | SIM-022, CMP-013…020, INT-001, 003 |
| `render/viewport.ts`, `store/appStore.ts` | **Fit with off-board parts** (changed 2026-12-18, exit review). The scene that Fit frames and panning reaches is the board plus one box per part or wire drawn off it: a part whose body boxes (`bodyRects`) leave the board's outline counts with its body boxes and pins (so its leads too); a wire with a bend off the board counts with its ends and bends. This replaces the fixed 6 × 3 box round each flexible-lead body, which the bench supply (6 × 3.6) outgrew. The zoom buttons' place in each layout is a keep-out, `--space-2` round it (phone: the column at the top-right, 8 px in; wide: the row at the top-right, 12 px in; constants mirror the CSS). When the centered fit at the usual margins would put the board or one of those boxes in it, the fit scale shrinks just enough to clear it, beside or below, whichever keeps it larger. `fitScale` does this, so `fit`, the zoom limits (REQ-BB-012), the pan clamp and a lesson frame's minimum all agree. Unchanged when nothing reaches the zoom buttons, e.g. the empty board at every size. The run pill, the phone toolbar and sheets aren't keep-outs: the toolbar and header are outside the board area; the pill (top-left, only while running) and peek sheets (bottom, only while open) come and go, and fitting round them would shrink the phone board, or change the zoom limits, whenever they did. **Instrument cards: the board slides clear** (changed 2026-12-18, exit review, "Slide, all cards"; it replaces the same day's shrink-to-fit beside the Scope card, which made holes and parts too small). This covers the cards that float on the board area on a wide screen: the Scope card (bottom-left, from 700 px), the Meter card (bottom-right) and, below 700 px, the Instruments card (bottom-right). Opening one slides the board, at its current scale, just far enough that the circuit clears every open card by `--space-4`. The circuit is every part (body boxes and pins), every wire segment, every probe clip drawn and, in a lesson, the step's marked holes (`render/layout.ts` `circuitBoxes`). The circuit stays inside the area's 16 px margins, clear of the zoom buttons' keep-out, and within the pan clamp; the empty board may run past the area's edge, and panning still reaches it, because the clamp's 20 % overlap rule already allows those places. The card boxes mirror the CSS (`cardBox` in `render/viewport.ts`). The Scope card is `--space-3` in from the left, 360 px wide, and counts as its whole column from 68 px down, because its height follows what it shows. The Meter card is `--space-3` in from the bottom-right, 300 px wide, and as tall as it was last measured (`App.tsx` reports its height to the store, `meterCardHeight`; 268 px, its height in every mode while nothing is wrong, until it has been measured). Its tallest box (362 px, with the blown-fuse note) would slide the board about 94 px further than the card needs in most cases. Until the player next touches, clicks or types after a card opens, the slide is redone when the Meter card's first measurement arrives (touch-sized controls make it taller than 268 px) and when the lesson step changes because the card opened (opening the meter completes "Open the multimeter", and the next step marks the holes to probe); later changes leave the view alone. The Instruments card is the Scope card's column at the right. Narrower areas narrow them as the CSS does. `slideClear` finds the smallest pan that clears all the open cards at once. If there is none at the current scale (a view zoomed in further than the circuit allows), it zooms out only as much as needed, round the circuit's middle, and never below Fit. If even at Fit the circuit can't clear every open card, it clears as many as it can (one card alone, Scope first). If it can't clear any, it takes the pan, among the farthest the margins allow each way, that leaves the least of the circuit under them. With no parts on the board, or nothing under a card, nothing moves. The zoom limits (REQ-BB-012) and the pan clamp don't depend on the cards; so a circuit wider than the room beside a card at Fit (at 1280 × 800, about 42 of the 63 columns beside the Scope card) stays partly under it. **Fit** with a card open is the usual Fit, at the same scale, then slid the same way. **Closing** a card: a view the player hasn't moved since it was last fitted slides back to the centered Fit; a view the player moved stays as it is. **Lessons:** the Meter card's box is always its bottom-right place. Because the slide keeps the step's marked holes clear of it too, the card only moves to the top (guidelines: Meter card) when the slide can't clear them. The phones' sheets are unchanged | BB-011, BB-012, UI-008, INS-005, INS-021 |
| `catalog/define.ts`, `parts/capacitor-*/def.ts`, `ui/binGroups.ts` (new), `ui/binFit.ts` (new), `ui/PartsBin.tsx` | **Parts bin** (changed 2026-12-18, exit review). `PartCategory` gains `capacitor`; both capacitors use it and the bin shows it as a **Capacitors** group right after Passive (`binGroups.ts` holds the order: Power, Passive, Capacitors, Protection, Semiconductors, Input). `PartDef.binName?`: the row's short name where the heading says the rest ("Ceramic", "Electrolytic"); the full `name` stays everywhere else, including search and accessible names. Fit (guidelines: Bin row): each row's level is 0 (as now), 1 (name `--text-sm`), 2 (also value `--text-xs`, value button padding-left and gap `--space-1`) or 3 (two lines at full size: the row wraps, icon and name on the first line, the value menu and count on the second with the value's text under the name; changed 2026-12-19, CI fix). `binFitLevel(overflowAt)` (pure) returns the first level whose overflow is at most 0.5 px, else 3; the row measures each level in a layout effect (before paint), always from level 0, so it can't oscillate. It runs on mount, when the chosen value or count changes, on a ResizeObserver of the row (skipped while the row has no width) and once fonts are ready. Overflow is the last flex child's right edge past the row's content box; the row's `--space-1` and the panel's `--space-2` padding make that `--space-3` from the panel's edge | INT-001, 002, 003, UI-011 |
| `ui/SliderRow.tsx` (new), `ui/Inspector.tsx` | Slider rows on part cards; capacitor, supply and USB status rows; pin control | INS-024, 025, CMP-014, 019, 020, SIM-022 |
| `catalog/define.ts`, `catalog/inputs.ts`, `ui/Inspector.tsx`, `ui/groupRows.ts`, `ui/format.ts`, `store/groupInspect.ts`, `ui/PinnedCards.tsx` | **Limits as set** (changed 2026-12-18, exit review). A number `InputDef` may carry `rating: 'maxCurrent'`: the input sets that rating as the card shows it (the bench supply's `limit`). `cardRatings(def, variant, inputs)` (pure) is `ratingsOf` with those inputs' values (default when unset, clamped) over it. The part card (limits in its tiles, the stopped Max current tile), the Reading table's Load and the pin strip's percentage use it, so a bench supply in CC reads "10.0 mA" "of 10 mA" with a full amber bar (`ui/format.ts` counts a share as over only above 1 + 10⁻⁶, so solver rounding at a held limit isn't red). The engine keeps `ratingsOf` for heat and failures; the supply never fails | CMP-019, INS-011, 013, 024 |
| `ui/Inspector.tsx`, `ui/PinnedCards.tsx`, `ui/headFit.ts` (new) | **Card head** (changed 2026-12-18, exit review; guidelines: Panel). One `CardHead` for part, wire and pinned cards: label, full name, then the icon actions, each `--space-1` from the next (changed 2026-12-19, CI fix; the actions keep `--space-1` between them). `useHeadWrap` measures before paint, always from the one-line layout: when the name overflows its place beside the label (`scrollWidth` > `clientWidth`), the head gets `data-wrap` and the name takes a second row under the label and actions, full width, wrapping between words. It runs again when the label or name changes, when the head's width changes and once fonts are ready | INS-010, 024, UI-011 |
| `ui/BottomSheet.tsx`, `ui/PinnedCards.tsx` | **Sheets clear the selection bar** (changed 2026-12-18, exit review; guidelines: Sheet). The selection bar floats over the stage's bottom edge (so the board never resizes under a finger). While it shows, the open sheet measures its height before paint and sits on it (`bottom`), and its half and full snaps and a fitted sheet's cap are fractions of the stage less the bar. The pinned strip sits at the sheet's top, measured from the stage, not at the sheet's height | MOB-009, INS-024, UI-011 |
| `ui/PinnedCards.tsx`, `ui/pinFit.ts` (new), `ui/App.tsx` | **Pinned rows** (changed 2026-12-18, exit review; guidelines: Pinned card). Each wide pinned card also holds its one-line row (the phone strip's `pinLine`, a button that opens the part, then Unpin); the column's `data-rows` shows the rows instead of the card bodies, all or none. `pinnedForm` (pure) keeps the cards only when the inspector card's full height, the gap and the cards' full height fit the column's height; otherwise rows. `fitPinned(stack)` measures before paint, always from the card form (so it can't flip): the inspector's `scrollHeight` plus borders, the cards' `scrollHeight`, the stack's height limit (its `maxHeight`: to the Meter card's top less `--space-3` when the card is below on that side, else to the board area's bottom less the gap) and the stack's gap. App runs it in a layout effect when the pins, selection, run state, damage or that limit change, and from a ResizeObserver on the inspector's content, the board area, the Meter card and the pinned cards. In row form the rows don't shrink and the inspector card scrolls | INS-024, UI-011 |
| `ui/PinnedCards.tsx` (new) | Pinned cards beside the inspector (wide) or as a strip (phone) | INS-024 |
| `ui/App.tsx` | Status pill text (Running · 0.1×, Paused at 1.234 s, too busy); Scope button in the Build group; instruments sheet on phones | SIM-023, INS-019…021 |
| `ui/failureText.ts` | Text for electrolytic backwards and over voltage, Zener and pot failures, USB cut-off | FAIL-020…022, CMP-020 |
| `ui-guidelines.md` | New components and tokens (§2.1), applied on approval | UI-011 |

`src/sim/` still imports nothing from UI, store, worker or DOM (REQ-SIM-016). No code outside `parts/` names a specific part (ADR-006). The capacitor's companion model lives in its folder, and the engine sees only the `reactive` hook.

## 2.1 UI components used
Existing: **Panel**, **Sheet**, **Button** (icon, secondary, ghost), **Menu / popover**, **Segmented control**, **Tile**, **Row (label / value)**, **Status pill**, **Status text**, **Toast**, **Keycap**, **Icon** (new icons: pause, step, scope, pin, knob). New, to be added to guidelines §3 (and tokens to §2) on approval:

| Component | Proposed rules |
|---|---|
| **Slider row** | A Row whose label (`--muted`) and value in words (tabular, right) sit above a full-width track. An icon Button − at the left of the track and + at the right step by the input's step. The thumb is `--touch` across on touch and 20 px with a fine pointer. The track is `--surface-2` and the filled part `--accent`. Arrow keys step, Page Up/Down step ×10, Home/End go to the ends. The value is announced politely while dragging, at most every 500 ms. |
| **Scope card** | The oscilloscope as a floating Panel, 360 px wide, at the board's bottom-left (desktop). While it's open there, or the Instruments card is, the board slides so the circuit isn't under it (§2 `render/viewport.ts`: Instrument cards; changed 2026-12-18, exit review). On phones it shares one **Instruments** sheet with the meter, which has a Segmented control **Meter / Scope** (see §8 Q2). On wide screens below 700 px, **Meter** opens the same Instruments content as one floating Panel at the bottom-right, and the header has no Scope button (product owner, 2026-12-17). It also opens by itself, showing that instrument, when the window narrows with an instrument on or one is turned on there (e.g. the M key), so a live display never hides. Top to bottom (in the Instruments sheet and card, right under **Meter / Scope**; the wide card the same): the screen, a 10 × 8 grid in `--line` on `--bg`, 16:10, full card width (its box sets the height; the SVG stretches to it); the probe line, one row of compact chips (CH1, CH2, Ground), each a Tile showing the hole or "No probe", `--touch` tall, still the drag source and the tap to put back, each channel chip followed by its on/off Switch (Ground wraps under only if a wider font leaves no room), with the "Channels read against …" hint under the line; the controls row with Time/div and V/div (per channel) as − value + steppers, **Auto**, and Trigger as a Menu (Off, Auto, Single; rising or falling; CH1 or CH2), with **Re-arm** while Single holds; and the readouts as Tiles, two columns, one per channel (Max, Min, Pk-pk, Avg, Freq). Trigger level is a draggable marker on the screen's right edge, `--touch` hit area. On phones, at half height the Scope tab shows the whole screen and the top of the board: `BottomSheet`'s `keep` names the screen, and the half snap is the larger of half the stage above the selection bar and the height that shows it whole (measured before paint and on resize), at most 0.75 of it (changed 2026-12-18, exit review). |
| **Pinned card** | A compact Panel showing a part's live Tiles (as REQ-INS-010) and heat bar, headed by the part label and name, with Unpin (icon Button) last. Wide: it stacks under the inspector panel on the same side, at most two. (Changed 2026-12-18, exit review: where the column can't show them in full under the inspector card, they collapse to one-line rows, as guidelines: Pinned card.) Phone: a one-line strip above the sheet's peek ("LED1 · 14.9 mA · 74%"), and tapping it opens the part. |
| **Run group** (layout §4 change) | Run/Stop, **Pause** (toggles to **Resume**; disabled while stopped), **Step** (disabled unless paused), **Time** (its label is the speed, "1×"; it opens a Menu with the speeds and the step size), Reset. **The Time menu absorbs controls as space shrinks** (changed 2026-12-16 and 2026-12-17, §8 Q3), so the header fits at every width in its fullest state (Sandbox, a damaged part, paused, 0.01×): from 1030 px all five are buttons; below 1030 px Step is the Time menu's first row; below 980 px Reset joins it; below 930 px Pause does too; below 760 px a lesson's Repair all does as well (the Sandbox's is in its Circuit menu, where Damage and Repair all go below 1310 px, with the header Paste dropped). Header labels sit under the icons up to 2019 px (guidelines §4; was 1979 px, changed 2026-12-19 so the header fits DejaVu Sans with room to spare). The Build group ends with **Scope** from 700 px, outside lessons (Phase 7a2 adds it there); below 700 px **Meter** opens the Instruments card instead (Scope card row). On phones Pause, Step and Reset are all Time-menu rows, so the toolbar keeps seven buttons (Parts, Wire, Meter, Run/Stop, Time, Undo, Redo). The menu (a non-modal dialog, guidelines Menu / popover) is one action row and a slider (changed 2026-12-18, second pass): its buttons have the header's icons above their labels; **Pause** (Resume), **Step** with its size as a Value select right beside it ("10 ms ▾": 1, 10 or 100 ms; choosing a size doesn't step), and **Reset**, each only where the header doesn't show it; then **Speed** as a Slider row over the seven speeds in order, its value in words ("0.1×") with − and +. Where the header already shows Step, the size is a "Step size" row with the same Value select. A lesson's Repair all, when held, is a full-width row under the actions. No Section headings. Pause, Step, the size and the speed leave it open; Reset and Repair all close it. Space and `.` work at every width. |
| Tokens | `--scope-1` (yellow) and `--scope-2` (cyan) for channel traces, probes and leads, plus a neutral `--scope-ground`. They are added to the token lint's allowed list and checked for 3:1 contrast on `--bg` in both themes. |

## 3. Data models / types

### 3.1 Part contracts (`catalog/define.ts`)
```ts
export type InputDef =
  | { key: string; label: string; type: 'boolean'; default: boolean }
  | { key: string; label: string; type: 'enum'; values: readonly string[]; default: string }
  // REQ-INS-025: sliders. Values are snapped to `step` and clamped to [min, max] everywhere.
  | { key: string; label: string; type: 'number'; min: number; max: number; step: number;
      default: number; unit: string; /** words for the value, e.g. "Room light" */ words?: readonly { at: number; text: string }[];
      /** The rating this input sets as the card shows it: the bench supply's current limit (added 2026-12-18) */ rating?: 'maxCurrent' };

/** How the engine is solving this instant (ADR-016). */
export interface StepInfo {
  /** dc: no state (today). hold: state as a source (paused, edits, first solve).
   *  open: unpowered (stopped, ohmmeter). be / trap: integration with step h. */
  method: 'dc' | 'hold' | 'open' | 'be' | 'trap';
  h: number; // seconds; 0 unless be/trap
}

/** Parts whose behavior depends on time (REQ-SIM-019). State is owned by the engine. */
export interface Reactive {
  readonly stateSize: number;                       // capacitor: 2 (v, i)
  /** Capacitances for step choice (§5.2): C between local terminals a and b. */
  capacitances(): ReadonlyArray<{ a: number; b: number; c: number }>;
  stampState(ctx: StampContext, inputs: InputMap, step: StepInfo, state: Float64Array): void;
  /** After a step converges: write the new state. */
  commit(view: SolutionView, inputs: InputMap, step: StepInfo, state: Float64Array): void;
}

/** Parts with slow internal state updated once per interval (USB cut-off; REQ-CMP-020). */
export interface Discrete {
  readonly stateSize: number;
  stampState(ctx: StampContext, inputs: InputMap, state: Float64Array): void;
  /** Returns true if the state changed in a way that needs a re-solve. */
  update(view: SolutionView, inputs: InputMap, dt: number, state: Float64Array): boolean;
}

export interface Device {
  // …existing members…
  readonly reactive?: Reactive;
  readonly discrete?: Discrete;
  /** 'model' failure effect: which side failed, from the last reading (pot: 'A' | 'B'). */
  failureDetail?(view: SolutionView, inputs: InputMap): string;
  /** Readings may now carry the device's state (capacitor voltage while stopped). */
  reading(view: SolutionView, inputs: InputMap, state?: Float64Array): DeviceReading;
}

export interface Ratings {
  // …existing…
  /** V; capacitors: load (V / max)² with the + leg positive (REQ-FAIL-022). */
  maxWorkingVoltage?: number;
  /** V; electrolytics: load (V / max)² with the + leg negative (REQ-FAIL-021). */
  maxReverseWorkingVoltage?: number;
}

export interface FailureDef {
  kind: 'burned-out' | 'overheated' | 'blown' | 'vented';    // vented: electrolytic
  /** 'model': the part's create() gets params.damaged = the detail (Zener short, pot side). */
  effect: 'open' | 'model' | { scale: Readonly<Record<string, number>> };
  sound: 'pop' | 'crackle' | 'snap' | 'sizzle';
}
```

### 3.2 Engine and snapshot
```ts
// sim/snapshot.ts
export interface Damage { kind: …; at: number; detail?: string }   // detail: 'model' effect
export interface FailureEvent { cause: … | 'overvoltage' | 'reverse-polarity'; … }
export interface SimSnapshot {
  // …existing…
  /** Fixed step in use (s); 0 on the DC path (REQ-SIM-020). */
  step: number;
  scope?: ScopeFrame;                            // REQ-INS-021…023
  /** Filled by the worker clock (REQ-SIM-023). */
  pace?: { speed: number; ratio: number; busy: boolean };
}

// sim/instruments/scope.ts
export interface ScopeConfig {
  channels: readonly [ScopeChannel, ScopeChannel];
  ground: string | null;               // hole of the shared clip; null: 0 V reference
  timePerDiv: number;                  // s, 1-2-5 from 100 µs to 10 s
  trigger: { mode: 'off' | 'auto' | 'single'; source: 0 | 1; edge: 'rise' | 'fall'; level: number };
  armed: number;                       // bumped by Re-arm (single)
}
export interface ScopeChannel { probe: string | null; on: boolean }
export interface ScopeFrame {
  t0: number; timePerDiv: number;      // sim time at the left edge
  columns: number;                     // 500
  channels: readonly [ChannelFrame | null, ChannelFrame | null];   // null: off or no probe
  trigger: 'none' | 'waiting' | 'triggered' | 'held';
  groundPlaced: boolean;
}
export interface ChannelFrame {
  min: Float32Array; max: Float32Array;    // per column, NaN where no data yet
  readouts: { max: number; min: number; pkpk: number; avg: number; freq: number | null; period: number | null };
}
```
V/div and offset are display settings. They stay on the main thread (`store/scope.ts`) and are never sent to the worker.

### 3.3 Worker protocol v4
```ts
| { v: 4; type: 'setPaused'; revision: number; on: boolean }     // REQ-INS-019
| { v: 4; type: 'step'; revision: number; seconds: number }      // 0.001 | 0.01 | 0.1
| { v: 4; type: 'setSpeed'; revision: number; speed: number }    // 0.01 … 10
| { v: 4; type: 'setScope'; revision: number; scope: ScopeConfig | null }
```
All existing messages move to `v: 4`, unchanged. Snapshot frames are posted with their `Float32Array` buffers transferred.

## 4. Interfaces
- `Engine.run(dt): void` advances time without building a snapshot. The worker uses it for budgeted chunks (SIM-023). `Engine.advance(dt)` is `run(dt)` then `solve()`-style snapshot creation, unchanged for callers and tests.
- `Engine.setScope(cfg | null)` (INS-021). Changing time/div or trigger clears the frame. Moving a probe keeps the time axis and starts the moved channel empty.
- `Engine.setInput` accepts numbers for `number` inputs (snapped and clamped; out-of-range values are clamped rather than erroring, so a slider can't break a run). It marks a discontinuity and re-chooses the step.
- `chooseStep(net, state, inputs, linearization) → { h, tauMin | null }` (pure, SIM-020).
- `createScope() → { configure, push(t, volts[]), frame() }` (pure, INS-021…023).
- Store: `sim.pause()`, `sim.resume()`, `sim.step()`, `sim.speed`, `sim.stepSize`, `scope.*`, `pins.toggle(id)`.

## 5. Algorithms

### 5.1 Choosing the path (SIM-019)
At every netlist build, the engine records whether any device has `reactive`. If none does, `advance` runs today's event-segment loop unchanged (regression-tested against every REQ-SIM-005 reference). `discrete` devices add a segment boundary at most every 10 ms, and their `update` runs at each boundary. If a device is reactive, `run(dt)` uses the stepped path (§5.3).

**Instantaneous solves** (`solve()`: while paused, after an edit, the snapshot after Run) stamp reactive devices with method `hold`: the capacitor is its stored voltage behind its ESR. Results then always agree with the stored charge. Unpowered solves (Stop, the ohmmeter) use `open`: only leakage conducts, and the state is frozen (REQ-SIM-022, open question 2 of the requirements).

### 5.2 Choosing the step (SIM-020)
At the start of a run, at every rebuild and at every input change:
1. Linearize the circuit at the last solution: the `hold` method, with every capacitor shorted through its ESR.
2. For each capacitor (a, b, C), inject 1 A from a to b, solve with the cached LU, and take R_th = v(a) − v(b). One factorization serves every capacitor.
3. τᵢ = R_th · C. Ignore non-finite or > 10⁶ s values (no path).
4. Capacitors with τᵢ < 100 µs (10 steps at the 10 µs floor) are **stiff**: too fast to follow at any allowed step, they always use `be`, whatever the step's method.
5. h = the largest value on the grid {10, 20, 50, 100} µs that is ≤ τmin / 200 over the other capacitors, and 10 µs if none is. With no such τ, h = 100 µs. Backward Euler is L-stable, so a fast mode decays within a step or two instead of ringing (the trapezoidal factor (1 − h/2τ)/(1 + h/2τ) tends to −1 as h/τ grows). Their charging then looks immediate at the step's scale, which is right: it is over before the next step.

The grid divides 1 ms, so Step sizes of 1, 10 and 100 ms are whole numbers of steps (REQ-INS-019 "exactly"). Shorting the other capacitors gives the smallest plausible R_th, which is the conservative choice.

Examples: 1 kΩ · 100 µF → τ = 0.1 s → 100 µs. 1 kΩ · 100 nF → τ = 100 µs → 10 µs (τ = 10·h: trapezoidal, error under 0.1%). 1000 µF straight across the 9 V battery → (1.5 Ω + ESR) · 1 mF ≈ 1.6 ms → 10 µs. 100 µF across it → 150 µs → 10 µs. 1 nF across it → 1.5 ns → 100 µs, stiff. That 1 nF beside a 1 kΩ · 100 µF RC → still 100 µs: the fast part no longer drags the slow one down. 1 kΩ · 1 µF (1 ms) → 10 µs, trapezoidal.

The floor keeps every circuit within REQ-SIM-024's 10 µs budget; nothing in Ch. 5–8 needs detail finer than 10 µs (the scope's fastest automatic timebase is set for these signals).

### 5.3 The stepped path (SIM-019, 021, 023; ADR-016)
```
debt += dt
while debt ≥ h (minus 1e-12):
  method = beLeft > 0 ? 'be' : 'trap'
  NR solve: reactive stamp with (method, h, state); starting guess = last step's solution;
            linear circuit and matrix unchanged → reuse LU, solve with the new RHS only;
            nonlinear → chord: reuse the kept LU while it converges fast (see Solver speed)
  commit every reactive device's state; beLeft = max(0, beLeft − 1)
  simTime += h; debt −= h
  scope.push(simTime, probe voltages)                       // §5.6
  window += h; if window ≥ 1 ms or a failure time falls inside: thermal update (§5.4)
```
- **Companion model (capacitor folder):** the series ESR is folded into a Norton equivalent, so no internal node is needed. BE: R_eq = h/C, V_eq = v. TRAP: R_eq = h/(2C), V_eq = v + i·h/(2C). Then the branch is a conductance G = 1/(R_eq + ESR) in parallel with a current source G·V_eq, plus the leakage conductance. Commit: the branch current a → b is i = G·(v_ab − V_eq), and the new capacitance voltage is v = v_ab − i·ESR.
- **Discontinuities** set `beLeft = 2`: run start, `load` (any edit), `setInput`, a failure, `setDamage` (Replace / Repair), Reset, and Resume from Pause. Resume counts because an edit made while paused may not have changed the netlist.
- **NR per step:** the same damped Newton and fallbacks as today (ADR-003 §4). A step that fails to converge holds the previous state, marks `not-converged` in the snapshot and sets `beLeft = 2`. It never throws.
- **Solver speed (SIM-024):** each step reuses work from the step before.
  - *Chord Newton.* Nonlinear circuits keep their factorization between steps too, under the same key as linear ones (edit, input, method, h, stiff set, discrete state). Each iteration re-stamps the devices at the current guess and solves for the correction from the residual, x ← x + LU⁻¹·(b − A·x). Solving for the new voltages directly with an old LU would be wrong: its error scales with the voltages, not the residual. If an iteration's update isn't below a quarter of the previous one, the rest of that solve refactors every iteration (plain Newton) and the newest factorization is kept. A chord solve that fails is retried once with plain Newton before gmin and source stepping.
  - *One-iteration steps.* With the previous step as the guess, a solve may finish after its first iteration, when that update is already under the tolerance (10⁻⁶ V + 10⁻⁶ relative) and KCL holds at the result.
  - Neither changes what counts as converged: every accepted step still has its update under the tolerance and its KCL residual within the limit, so accuracy is unchanged (the reference tests of §7 still apply). The DC path is unchanged.
  - *The heat-window solve* (the instantaneous `hold` solve once per 1 ms window, for loads and the snapshot) starts from the last step's voltages and keeps its own chord factorization.
  - *Less work per iteration.* The stamping (one context per device) is kept while the key holds and every device's inputs and state are the same objects; the engine keeps those arrays per netlist, build and input version, so the check is one comparison. The stamping records which matrix entries were ever stamped, so clearing the matrix and the residual visit only those. A kept factorization takes the unknowns in a fill-reducing order (greedy minimum degree, so rails go last) and indexes its nonzeros for the triangular solves. The matrix is kept with the cache, and the result reuses the readings from the final KCL check.
- **Time debt:** a partial step's time carries to the next call, so sim time is always a whole number of steps. `advance(0.25)` at h = 100 µs does exactly 2500 steps.

### 5.4 Heat, drain and discrete state on the stepped path (FAIL-020…023)
Heat equations are linear in load, and every thermal τ is ≥ 0.1 s, so the engine samples loads once at the start of each **1 ms window** and integrates heat analytically across it (`advanceHeat`). This keeps today's "constant load between events" rule. `timeToFail` inside a window shortens the window, so failures land within one step of the true time. Battery drain and `discrete.update` use the same windows. The episode peak tracks the largest sampled load.

Check against REQ-FAIL-023: the first window of 1000 µF across 9 V samples about 6 A (s ≈ 36 for the 1 A rating) for 1 ms, which adds about 0.007 heat. The battery doesn't fail, and the capacitor has no current rating.

### 5.5 Pacing, speed, Pause and Step (SIM-023, INS-019, 020)
Worker clock, every 50 ms tick:
```
want = min(wall elapsed, 0.25 s) × speed
budget = 30 ms of wall time
done = 0
while done < want and now − tickStart < budget: engine.run(min(chunk, want − done)); done += chunk
       // chunk = 5 ms of sim time, or less at high step counts (≤ 2000 steps)
ratio = smoothed (done / want) over the last 1 s;  busy = ratio < 0.95 for ≥ 1 s
post snapshot with pace {speed, ratio, busy}      // every tick while transient or scope on,
                                                   // otherwise today's rules
```
Time that didn't fit in the budget is dropped. It is never carried, so the run slows down instead of jumping ahead. Pause stops the interval but keeps power on, and edits are still answered with `hold` solves. Step calls `engine.advance(seconds)` once and posts. Speed takes effect at the next tick.

### 5.6 Oscilloscope (INS-021…023; ADR-017)
- **What it measures:** v(probe node) − v(clip node), or the probe node against the 0 V reference of its island when the clip isn't placed. A probe in an empty strip reads 0 V. Probes are **ideal**: they observe and don't load (ADR-017, §8 Q1).
- **Samples:** `push(t, [v1, v2])` happens after every solve: each step on the stepped path, and each segment boundary, `setInput`, edit and Step on the DC path. Each sample holds until the next one (piecewise constant), so DC circuits produce exact edges at the moment an input changed, with no extra solves.
- **Buffer:** a ring of 1000 columns (two screens). Column width = timePerDiv × 10 / 500. Each column keeps min, max, time-weighted sum and duration. A push that spans several columns fills them all.
- **Trigger:** the scope checks the raw sample stream for crossings of `level` on the source channel, in the chosen direction, with 2% of the screen's range as hysteresis. With mode **off**, the frame is the latest 500 columns and scrolls. With **auto**, the frame aligns on the latest crossing that has a full screen after it, placed one division from the left; with no crossing in the last two screens it free-runs. With **single**, it waits, then captures the first crossing's screen and holds it (`held`) until `armed` changes.
- **Readouts** over the frame's columns: max, min, pk-pk and the time-weighted average. Frequency uses the crossing times of the mid-level (hysteresis 10% of pk-pk): the time of the sample that crosses, from the stream of change points within the frame, or from the column averages when that stream no longer reaches back to the frame's start. Period = (t_last − t_first)/(n − 1), shown only when n ≥ 3 crossings and pk-pk > 20 mV, otherwise "—". On a toggle every 5 ms the crossings are exact, so this reads 100 Hz.
- **Auto** (main thread, `store/scope.ts`): it picks time/div so the last two screens' crossings show 2–5 periods (or keeps 100 ms/div for non-repeating signals), V/div so pk-pk spans 4–6 divisions, and offset so the trace is centered.

### 5.7 New part models (CMP-013…020)
| Part | Model | Inputs | State / failure |
|---|---|---|---|
| Ceramic capacitor | Companion (§5.3), ESR 10 mΩ, no leakage | — | reactive (v, i); 50 V rating shown only |
| Electrolytic | Companion, ESR by value (0.05–2 Ω, table in folder), leakage R = 1 MΩ × (100 µF / C) | — | reactive; voltage-rated loads; `vented`, effect `open`, sound `pop`; τ_thermal 1 s |
| Potentiometer | Two conductances A–W = 1/(R·max(p, 0.01)), W–B = 1/(R·max(1−p, 0.01)) | `position` 0–100 %, step 1 | Rating on total track power 0.1 W. Failure `model`: `failureDetail` names the hotter side, and the damaged model opens that side |
| LDR | Conductance; log R piecewise-linear in light: 0 % → 1 MΩ, 50 % → 10 kΩ, 100 % → 200 Ω | `light` 0–100 %, words Dark / Dim / Room light / Bright / Sunlight | 0.1 W; `open` |
| Thermistor | R = 10 kΩ · exp(B (1/T − 1/298.15)), B = 3950 | `temperature` −20…100 °C, step 1 | 0.1 W; `open` |
| Zener | Shockley forward (diode parameters) plus a reverse exponential at Vz with Rz (5 Ω for 3.3 V, 10 Ω for 5.1 V, 15 Ω for 9.1 V), pnjlim on both junctions | — | 0.5 W. Failure `model`: damaged = a 1 Ω short |
| Bench supply | Norton CV source, R_out 0.05 Ω, with a smooth current limit i = i_cv − softplus_w(i_cv − I_lim), w = 0.5 % of I_lim; nonlinear | `voltage` 0–15 V step 0.1; `limit` 0.01–1 A step 0.01 | Never fails. Output `cc` = i > 0.98 · I_lim. Its card compares current with I_lim as set (`rating: 'maxCurrent'` on `limit`), not the 1 A rating |
| USB 5 V | Norton 5 V / 0.2 Ω, with series 1 kΩ when tripped | — | `discrete` (overload time, tripped, clear time): trip after 50 ms above 0.5 A; reset after 0.5 s with load R = v/i > 10 Ω. Outputs `tripped`, `wouldDraw` = 5 / (0.2 + R_load) |

Bench supply and USB are `source` parts with `flexibleLeads` and bodies beside the board, like batteries (product D2). The capacitors, LDR, thermistor and Zener are two-leg parts with `separatePins` defaults. The electrolytic and Zener are `polarized`, so they get Flip. The pot has three legs in three adjacent rows of one column, and Rotate works.

**Visuals:**
- Ceramic: an orange-brown disc with the three-digit code.
- Electrolytic: a dark-blue can with a light stripe of "−" marks on the − side, and the µF and V printed. When vented, its top is bulged and split.
- Pot: a square body with a round knob whose pointer shows the position. Drag rotates it: on the knob, move up or right to increase, using pointer travel, with 200 px for the full turn.
- LDR: a disc with a squiggle, plus a small sun glyph whose fill follows the light level.
- Thermistor: a bead with a tag showing the temperature, e.g. "25 °C".
- Zener: an orange glass body with a black band, longer than the 1N4001's, and the text "5V1".
- Bench supply: a box with two 7-segment-style readouts (V, A) and a CV/CC lamp.
- USB: a small USB plug block with a "5V" lamp that goes out when tripped.

All visuals are readable at 375 px when zoomed to fit.

### 5.8 Slider inputs, saving and undo (INS-025)
A Slider row sends `sim.setInput` at most once per animation frame while dragging, and once more on release. The release is the range's native `change` event, listened for on the element itself: the app loads `preact/compat`, which turns an input's `onChange` prop into a second `input` listener. Keys and − / + send at once. Inputs aren't document edits, so nothing is added to undo history (as with button presses today). They are part of the saved `InputState`, so autosave picks them up through today's input path. The link encoding writes `round((v − min) / step)` as a uint. Decoding clamps and snaps. JSON import validates against the def and clamps. A lesson can fix a value through its locked-input list (Phase 7a2 will use it); in 7a the slider is disabled with the reason "Set by the lesson".

### 5.9 Pinned cards (INS-024)
`store/pins.ts` holds `PartId[]`, at most 2 on wide screens and 1 on phones; a new pin replaces the oldest. Each card renders the same tiles component as the inspector card, from the latest snapshot. Pointing at a card sets `editor.hoverItem` and the pointed part, which outlines the part as a Reading table row does in 6b. Pins are dropped when the part is deleted, when a lesson starts or ends, and when a circuit is opened. They are not saved.

**Row form, wide** (changed 2026-12-18, exit review). The inspector card is sized first, in full. The pinned cards take what is left of the column: in full if they fit, else all of them as one-line rows (`pinLine`, the phone strip's text, live; Unpin; `--touch-fine` tall with a fine pointer, `--touch` on touch). Clicking a row selects its part, as the strip does; pointing at a row outlines its part, as the cards do. If the rows and the full inspector card still don't fit, the inspector card scrolls and the rows keep their height. With nothing selected the cards sit alone and collapse only if they don't fit in full. The column's height is the stack's limit: from below the zoom row to the Meter card's top (less `--space-3`) when it is open on that side, else to the board area's bottom. `pinnedForm({ available, inspector, cards, gap })` is the pure decision; `fitPinned` measures from the card form each time and sets `data-rows` on the pinned column before paint. Phones keep the strip.

## 6. Error handling
- No path from a capacitor to anything gives an infinite R_th, which is ignored, so the default step applies. A capacitor alone with its legs in one strip is bypassed, and the "one strip" mistake applies as today.
- A step that doesn't converge holds the previous state, sets the status to `not-converged` and gets a backward-Euler restart. The run continues, and the board shows today's "couldn't solve" diagnostic.
- Non-finite state (should be impossible) resets that part's state to 0 with a diagnostic, never `NaN` in a snapshot (fuzz-tested, SIM-024).
- A too-small step on a slow device shows "Running at 0.3× (too busy)". Nothing is skipped and the UI stays responsive, because the work happens in the worker in budgeted chunks.
- Out-of-range slider values from a file or link are clamped and snapped, never rejected.
- When the scope's probe hole is removed by an edit, the channel shows "No probe" and the probe returns to the card.
- When the worker restarts (REQ-SIM-015), capacitor and USB state are lost, like heat. The worker restores the scope config and speed with the other settings it already restores.

## 7. Test strategy
| REQ ID | Level | Test file | Notes |
|---|---|---|---|
| SIM-019 | unit, property, regression | `sim/transient/stepper.test.ts`, `sim/reference/reference.test.ts` | BE start-up removes TRAP ringing (overshoot ≤ 1%). KCL each step on generated RC networks. DC references identical to before. Determinism |
| SIM-020 | unit | `sim/analysis/timestep.test.ts` | The requirement's examples; no-path fallback; grid divides 1, 10 and 100 ms |
| SIM-021 | reference | `sim/reference/transient.test.ts` | Charge and discharge at τ and 5τ; four τ from 1 ms to 100 s (the 100 s case runs with a coarse grid in under 2 s); RC + LED fade against a hand-stepped reference |
| SIM-022 | unit | `sim/engine.test.ts` | Charge kept across Stop/Run, move and undo; cleared by Reset, Replace, delete and load; reading shows voltage while stopped |
| SIM-023 | unit | `worker/clock.test.ts` | Fake timers: ratios at 0.1×, 1× and 10×. A forced-slow engine shows `busy`, never skips, and keeps the tick under budget. Heat at 10× fails at the same sim time |
| SIM-024 | bench, fuzz | `sim/perf.test.ts`, `sim/fuzz.test.ts` | 40-part bench (resistors, LEDs, 5 capacitors, h = 10 µs); fuzz includes every new part |
| CMP-013…020 | unit, conformance | `parts/<kind>/<kind>.test.ts`, `catalog/conformance.test.ts` | Each requirement's numbers. Visual tests for code, stripe, knob, readouts and the vented can |
| FAIL-020…023 | unit, reference | `sim/thermal/failures.test.ts`, `sim/reference/failures.ts` | Each table row. Pot plus LED burns the LED first. Surge and short cases don't fail |
| INS-019, 020 | unit, E2E | `store/simBridge.test.ts`, `interact/keyboard.test.ts`, `tests/e2e/time.spec.ts` | Pause keeps results. Step of 10 ms is exact. Space and `.` keys. Speed menu by touch |
| INS-021…023 | unit, E2E | `sim/instruments/scope.test.ts`, `store/scope.test.ts`, `tests/e2e/scope.spec.ts` | Frames, trigger modes, 100 Hz readout, Auto. The roadmap exit check: E2E captures an RC charging curve on desktop and mobile-touch |
| INS-024 | unit, E2E | `store/pins.test.ts`, `tests/e2e/pins.spec.ts` | Limit 2/1, replace oldest, drops on delete |
| INS-025 | unit, E2E | `ui/SliderRow.test.tsx`, `save/link.test.ts`, `save/roundtrip.test.ts`, `tests/e2e/sliders.spec.ts` | Keys, step, clamping, round-trip exact, no undo step |
| UI-011 | lint, screenshots | `scripts/ui-lint.ts`, exit review | Each new surface at 1280 × 800 and 375 × 812 |

Every E2E spec runs in the `desktop` and `mobile-touch` projects (ADR-008).

## 8. Open questions (all decided 2026-12-16 as proposed in **bold**)
1. **Scope probe loading.** The voltmeter is a 10 MΩ part. Making scope probes 10 MΩ parts needs a "reference" terminal when the clip isn't placed. **Proposed: ideal probes that don't load the circuit**, documented in ADR-017. The difference from a real 10 MΩ probe is under 1% for any source resistance up to 100 kΩ. It only shows in a dark LDR divider, which lessons measure with the meter.
2. **Meter and scope on phones.** The guidelines allow one sheet at a time. **Proposed: one Instruments sheet with a Meter / Scope segmented control; both instruments stay live, and their probes stay on the board, whichever tab is shown.** On wide screens they are separate cards (meter bottom-right, scope bottom-left).
3. **Run group on phones.** **Proposed: Pause and a Time button are added. Step is the first row of the Time menu on phones and its own button on wide screens. All buttons keep their labels (layout §4).** The exit review checks that the phone toolbar fits at 375 px. If it doesn't, Reset moves into the Time menu. **Changed 2026-12-16 (product owner):** at 375 px the phone toolbar row (359 px) fits seven 44 px buttons; Pause and Time would make nine (at least 438 px), and moving Reset into the Time menu still leaves eight (at least 390 px). The header also overflowed at 600–870 px in the Sandbox (measured). So the Time menu absorbs controls as space shrinks: on phones Pause, Step and Reset are rows of the Time menu; on wide screens Step moves in below 1100 px, Reset below 900 px and Pause below 700 px (breakpoints measured in the Sandbox, the fuller header, with room for wider fonts) (§2.1). **Changed 2026-12-17 (product owner):** the header must fit at every width even in its fullest state (a damaged part so Repair all shows, paused so Pause reads Resume, 0.01×, Damage and Paste shown). Measured that way, the Sandbox overflowed at 1100–1230 px, where Damage, Repair all and Paste join the header, and at 1700–1860 px with labels beside the icons. Breakpoints now leave at least 40 px to spare for wider fonts: labels under the icons up to 1899 px; Damage, Repair all and Paste in the header from 1250 px (was 1100 px); Step, Reset and Pause into the Time menu below 970, 920 and 870 px; a lesson's Repair all below 700 px. **Then (T14; product owner, 2026-12-17):** the Scope button moved every cut-off up (§2.1 now has the numbers), and below 700 px Scope leaves the header for the Instruments card.
4. **Performance risk on REQ-SIM-024 (Should).** A 40-part nonlinear circuit at 10 µs needs about 8 µs per step. Dense LU at ~30 unknowns with one NR iteration is about that. **Proposed: keep the target. If the bench misses it, log it and move the tuning (sparse LU or NR bypass) to Phase 9 rather than add complexity now.** Real-time at the default 100 µs step has about 10× headroom. **Changed 2026-12-16 (product owner):** the bench missed (about 2.1 s), and the tuning is done in this phase instead (§5.3, Solver speed).
5. **Thermal window of 1 ms on the stepped path** (§5.4) rather than per step. **Proposed: yes.** Heat errors are under 1% for thermal τ ≥ 0.1 s, and it keeps per-step cost to the solve itself.

## 9. ADRs
- **New:** [ADR-016](../decisions/ADR-016-stateful-devices-and-stepping.md), stateful devices, the stepped path, step choice and pacing. It refines ADR-003 §5.
- **New:** [ADR-017](../decisions/ADR-017-oscilloscope-sampling.md), oscilloscope sampling in the worker. It extends ADR-009.
- **Affected:** ADR-010 (runtime state now includes reactive and discrete device state, which is cleared like heat), ADR-015 (number inputs in links: a step index, with no version change), ADR-006 (new optional `reactive` and `discrete` hooks, still inside part folders).
