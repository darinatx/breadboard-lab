# Writing lessons

A lesson is one JSON file in `content/lessons/`, named after its `id`, and listed in `content/lessons/index.json`. The app checks every file when it loads; a file with a mistake shows in the lesson list as unavailable, with the reason. The machine-readable schema is `src/lessons/lesson.schema.json` (regenerate it with `npm run lessons:schema` after changing `src/lessons/schema.ts`).

Lessons never compare your layout with a drawing. Objectives are checked against the **simulation**: what lights, what current flows, what the meter reads, how parts are connected.

## The index

```json
{
  "chapters": [
    { "chapter": 1, "title": "Breadboard basics", "lessons": ["ch1-01-first-light", "ch1-02-jumper-wires"] }
  ]
}
```

A lesson's `chapter` and `order` must match its place in the index (`order` counts from 1). Lessons unlock in index order.

## Fields

| Field | What it is |
|---|---|
| `id` | Same as the file name without `.json`. |
| `chapter`, `order` | Where it sits in the index. |
| `title` | Shown in the list, the header and the intro. |
| `mode` | Optional: `checklist` (the default) shows every objective at once; `steps` shows one at a time. See [steps lessons](#steps-lessons). |
| `intro` | The intro dialog text ([text format](#text)). At most 90 words. |
| `introFigure` | Optional [board figure](#board-figures) under the intro. |
| `start.doc` | The circuit the lesson starts with: a normal circuit document (`schemaVersion`, `board`, `parts`, `wires`). May be empty. |
| `start.locked` | Ids of start parts and wires the player can't move, delete or change. Inputs such as buttons still work. |
| `start.meter` | Optional starting meter mode: `off`, `V`, `A`, `ohm` or `continuity`. |
| `roles` | Names the objectives and text use for parts. See [roles](#roles). |
| `bin` | The parts the player may add: `{ "defId": "led-red", "max": 1 }`. `max` is optional. Locked start parts don't count. |
| `tools` | `{ "wire": true, "meter": false }`: whether the Wire and Meter tools are offered. |
| `objectives` | A list of `{ "id", "text", "check" }`. `id` is unique in the lesson, `text` is the checklist line, `check` is an [objective](#objectives). |
| `hints` | Exactly three `{ "text" }` hints, from a nudge to the answer. The third also has a `ghost`: a working layout drawn faintly on the board. A steps lesson that builds nothing (lesson 1.1) may have `[]`. |
| `detectors` | Mistake detectors to run. See [detectors](#detectors). |
| `recap` | The "Why this works" text after completion. `{{ROLE.key}}` shows the player's own numbers. |

### Ghost

```json
"ghost": {
  "parts": [{ "id": "G1", "defId": "led-red", "label": "LED1", "rotation": 0, "pinHoles": { "anode": "c10", "cathode": "c12" } }],
  "wires": [],
  "meter": { "mode": "A", "red": "a12", "black": "bottom-:10" }
}
```

Ghost ids must not clash with start ids. The start circuit plus the ghost must complete the lesson; the content test checks it. `meter` is optional and shows where the probes go. Ghost wires are routed around the parts when drawn, so give them `"bendPoints": []`.

Two optional layout fields, in `start.doc` and in the ghost:

- On a wire, `"route": true` routes it around the parts when the lesson starts. Without it, the wire keeps the `bendPoints` the file gives it.
- On an LED, `"bodySide": -1` puts the dome on the other side of its legs. Use it when the dome would sit on another part.

## Steps lessons

With `"mode": "steps"` each objective is a **step**. The player sees finished steps as a short ticked list, the current step in full, and only "Step 2 of 6" of what's left. A finished step stays finished for the rest of the attempt, so "light the LED" can be followed by "now take the wire out".

A step may add:

| Field | What it is |
|---|---|
| `tip` | A one-line tip shown with the step, free (at most 20 words). |
| `marks` | `{ "holes": ["c10"], "roles": ["LED1"] }`: a pulsing ring on each hole and an outline around each role's part. When the step starts the board pans to show them. Name the same places in the text too. |
| `figure` | A [board figure](#board-figures). |

Circuit checks (all the [objectives](#objectives)) need the simulation running and settle for 0.5 s, as usual. Steps lessons may also use these step-only checks, at the top level only:

| Kind | Finished when |
|---|---|
| `info` | The player presses **Next**. Use it to explain before asking for anything. |
| `point` | The player points at `hole` for 0.5 s (hover with a mouse, press and hold on touch), and the holes that light up include every `includes` hole and none of the `excludes` holes. Works while stopped. |
| `action` | The player does `action` after the step starts: `run`, `stop`, `open-bin`, `place` (a part or a wire), `flip`, `delete`, `open-meter` or `undo`. |
| `damaged` | The role's part fails, or would have with damage off. That damage costs no star; use it to show why a part matters. |

```json
{ "id": "strip", "text": "Point at hole **c10**.", "check": { "kind": "point", "hole": "c10", "excludes": ["f10"] }, "tip": "Mouse: hover. Touch: press and hold.", "marks": { "holes": ["c10"] } }
```

## Board figures

A figure draws part of the real board, turned the way the player sees it, with numbered badges and a numbered caption list (which screen readers read):

```json
{ "rows": [1, 12], "showStart": false, "labels": [{ "target": "c10", "text": "A hole" }, { "target": "channel", "text": "The middle channel" }, { "target": "top+", "text": "The + rail" }] }
```

`target` is a hole or one of `channel`, `top+`, `top-`, `bottom+`, `bottom-`; at most 6 labels. `showStart` also draws the lesson's start circuit.

## Holes and pins

- Strip holes: column letter and row number, e.g. `c10`. Columns a–e and f–j are the two halves; each row of five is one strip.
- Rails: `top+:N`, `top-:N`, `bottom+:N`, `bottom-:N`, where N counts holes along the rail from 1.
- Pin references in objectives: `ROLE.pin`, e.g. `LED1.cathode`, `B1.+`, `S1.1a`.

## Roles

A role is a name like `LED1`, `R1` or `S1` with a part kind:

```json
"roles": {
  "B1": { "kind": "battery", "part": "B1" },
  "LED1": { "kind": "led" }
}
```

- With `part`, the role is that locked start part.
- Without it, the app finds the player's part: first a part whose label matches the role, then whichever assignment meets the most objectives. Ties keep the current assignment, then label order. Players can build with any labels.
- An objective about a role no part fills is never met, even "is not lit".

## Objectives

Every objective must hold for half a second of simulation time before it ticks. A ticked objective stays ticked until the circuit changes.

**`part-state`**: a part is lit or dark.
```json
{ "kind": "part-state", "role": "LED1", "state": "lit", "value": true }
```

**`range`**: a current through a part, or a voltage between two pins, is within bounds (inclusive). The panel shows the live value.
```json
{ "kind": "range", "quantity": "current", "role": "LED1", "min": 0.005, "max": 0.01 }
{ "kind": "range", "quantity": "voltage", "plus": "R1.1", "minus": "R1.2", "min": 3, "max": 4 }
```

**`meter-reading`**: the meter is in this mode and reads within bounds.
```json
{ "kind": "meter-reading", "mode": "V", "min": 8.8, "max": 9.1 }
```

**`connection`**: two roles are in series (they share exactly one node and nothing else touches it) or in parallel (both pins on the same two nodes), or two pins are on the same node. In A mode the meter counts as a wire.
```json
{ "kind": "connection", "relation": "series", "roles": ["R1", "LED1"] }
{ "kind": "connection", "relation": "same-node", "pins": ["LED1.cathode", "LED2.cathode"] }
```

**`conditional`**: for each case of input values, the nested objective holds. The objective ticks once the player has shown every case. Input keys: `pressed` (pushbutton, `true`/`false`), `position` (slide switch, `"a"`/`"b"`).
```json
{
  "kind": "conditional",
  "inputs": [{ "role": "S1", "key": "pressed" }],
  "cases": [
    { "values": [true], "then": { "kind": "part-state", "role": "LED1", "state": "lit", "value": true } },
    { "values": [false], "then": { "kind": "part-state", "role": "LED1", "state": "lit", "value": false } }
  ]
}
```

**`no-damage`**: nothing has failed in this attempt, and no part is running over its rating right now.
```json
{ "kind": "no-damage" }
```

**`all`** / **`any`**: every one, or at least one, of the nested objectives.
```json
{ "kind": "all", "of": [{ "kind": "part-state", "role": "LED1", "state": "lit", "value": true }, { "kind": "no-damage" }] }
```

`frequency` is reserved for a later phase; a lesson that uses it is rejected.

## Detectors

Mistake detectors show a card naming the mistake and how to fix it. List the ones that fit the lesson:

| Id | Fires when |
|---|---|
| `led-backwards` | An LED or diode in a powered loop has its long leg on the − side. |
| `one-strip` | A two-leg part has both legs in the same strip, so it does nothing. |
| `wrong-rail` | A battery's + side is connected to a − rail, or its − side to a + rail. |
| `not-across-channel` | A pushbutton doesn't straddle the middle channel, so it's always closed. |
| `ammeter-parallel` | The meter is in A mode across a part instead of in the loop. |

## Text

Lesson text is plain text with a few marks:

- A blank line starts a new paragraph.
- `**bold**` and `*italic*`.
- `[LED1]` shows the role as a chip with the player's own label for that part.
- `{{LED1.current}}` shows a live number: `current`, `voltage`, `power` or `resistance`. Used in the recap.

## Solution fixtures

Every lesson ships with test circuits in `tests/fixtures/lessons/<id>/`:

```json
{ "kind": "solution", "description": "LED in column b", "doc": { "…": "the whole circuit" }, "meter": { "mode": "V", "red": "bottom+:5", "black": "bottom-:5" } }
```

- At least **two** `solution` fixtures that differ in what the player added, and at least **one** `near-miss` that must not complete.
- Fixtures keep every locked start part unchanged and add only bin parts, within `max`.
- `meter` is optional.

A steps lesson's fixture also lists `events`, what the player does, in order. `doc` is the start circuit:

```json
"events": [{ "next": true }, { "point": "c10" }, { "add": { "wires": [{ "id": "w1", "from": "c10", "to": "f10", "color": "black", "bendPoints": [] }] } }, { "run": 1 }]
```

Events: `next`, `point` (a hole), `action`, `add` (`parts` and `wires`), `remove` (ids), `flip` (a part id), `replace` (a part id), `meter` (`{ mode, red, black }`) and `run` (seconds). A steps lesson's ghost must be what one of its solutions adds.

## Writing for beginners

Every lesson is reviewed against this list (REQ-LES-025):

1. **One new idea per lesson.** If you need two, write two lessons.
2. **Explain every new word where it first appears**, in bold, in the same sentence or the next.
3. **Short:** intros at most 90 words, steps at most 40, tips at most 20. The content test enforces it.
4. **Say how, the first time.** The first time a lesson needs an app action (place a part, wire, flip, Run, the meter, holding a button), say exactly how, for touch and for a mouse: in a step, or in a checklist lesson's intro. Never use internal pin names ("1a", "2b"); describe legs by what the player sees. When a goal checks cases of two inputs, tell the player to try them all, naming "both" and "neither".
5. **Name places in words** as well as marking them: "hole **c10**", "the blue **−** rail". Never say top, bottom, left or right for a place on the board: the board turns with the screen, so on a phone the rails run down its sides. Use holes, rows ("near row 1"), rail colors and signs, or a marker.
6. **Check building steps with the circuit**, not with `action` or `point`. Those are for teaching the board and the app.
7. **Assume only earlier lessons.** Chapters 2–4 may use what Chapter 1 taught, and nothing else.
8. **Wires to a rail run straight across.** A wire, probe or marked pair from a row to a rail uses the rail hole level with that row (`bottom-:9` beside row 12). Rail holes come in groups of five with a gap, so where the rail has none beside the row, use the next hole along. The content test enforces it.
9. **Claim only what the simulation shows.** A backwards LED *stays dark*. Don't say it blocks the current or is a one-way door: on 9 V it breaks down past its 5 V reverse limit and current flows backwards, which the inspector shows. The content test rejects those phrases.
10. **Parts don't overlap, and wires leave the player's holes clear.** A starting wire is drawn as the file gives it, over every hole in between, so end a row's wire at the hole nearest its rail (a or j), or mark it `"route": true`. No starting wire may cross a hole a step marks or the ghost uses. In a starting circuit or a ghost, no part's body may cover another's: an LED's dome sits beside its legs, so use `"bodySide": -1` when it would land on a part. The content test checks bodies (REQ-LAY-011); the E2E lesson tests check holes.
11. **A step checked by the circuit says to press Run** in its own text. The step card adds no reminder of its own.
12. **Numbers in recaps come from the player's own circuit** (`{{LED1.current}}`), only where they're meaningful at the end.
13. **Say what icon buttons look like.** On a wide screen the inspector's Delete and Flip are icons; on a phone they're words. Name the button and its look: "press **Delete** (the trash can)", "press **Flip** (the ⇄ arrows)". The content test checks this.
14. **Rings guide, then fade.** A step's marked holes are the two ends of the one part or wire it asks for, never the ends of a whole loop. Use them while a lesson teaches how to place something; leave them out once the player can do it. Once a lesson in a chapter builds without rings, no later lesson in that chapter marks holes: the player builds from the plan, and Run, mistake cards and hints tell them what's wrong. The content test checks both.
15. **A step asks only for what it checks.** If a step's check is opening the meter, its text says only that; "set it to **A**" goes in the step whose `meter-reading` check needs amps. Otherwise the step ticks with half of it undone. The content test checks it.
16. **Name only values the player has.** A resistor value in the intro, steps, hints or recap must be in the bin or the starting circuit, so a player who wants to try it can. The result of a sum worked out in the text ("470 Ω + 470 Ω = 940 Ω") is exempt. The content test checks it.

## Checking lessons

```bash
npx vitest run src/lessons/content.test.ts
```

This loads the index and every lesson, runs every fixture and the ghost through the real simulation (replaying a steps lesson's events), holds each conditional case long enough to settle, and checks the word limits. `npm run check` validates types and formatting.
