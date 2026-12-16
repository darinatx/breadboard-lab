# ADR-006: Components are self-registering part folders

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Amended:** 2026-12-14 — visual registry placed in `render/`, not `catalog/`, to keep `catalog/` pure.
- **Requirements affected:** REQ-CMP (all), REQ-NFR, G6 (extensibility)

## Context
The product owner wants to keep adding components over time, including new kinds of parts (e.g. a servo, another microcontroller board), not only new values of existing ones. If knowledge about each kind is spread across the engine (a `switch` on kind), the renderer, the inspector and the parts bin, every new part touches many files and risks breaking others.

## Options
1. **Central catalog + switch statements** in the engine and renderer. Simple at first; every new kind edits 4–6 shared files.
2. **Pure data definitions with a fixed set of generic models** (e.g. "two-terminal nonlinear"). New values are easy, but genuinely new behavior (a motor, a 555, a microcontroller) doesn't fit.
3. **Part folders:** each kind is a folder with a data definition, an electrical model, a visual and tests, discovered automatically.

## Decision
Use **part folders** (option 3) under `src/parts/<kind>/`:

| File | Contents | Purity |
|---|---|---|
| `def.ts` | `definePart({...})`: pins, variants, params, ratings, failure behavior, category, description, inspector fields, interactive inputs | Pure data |
| `model.ts` | `defineModel({...})`: creates a `DeviceModel` (stamps, limiting, state, readings) | Pure, no UI |
| `visual.tsx` | `defineVisual({...})`: SVG body, leg style, damage looks, live effects (glow, spin) | UI side |
| `<kind>.test.ts` | Model reference tests with REQ IDs | — |

Registries are built with `import.meta.glob`: defs and models in `src/catalog/` (pure), visuals in `src/render/` (UI side), so the worker bundle never includes visuals. Nothing outside `parts/` imports a specific part; the engine, renderer, inspector and parts bin only use registries and the declared fields (e.g. the inspector renders whatever `inspector` fields a def lists).

A def may also declare `separatePins` (Phase 5): pin pairs that must sit on different board nets, and which beginner mistake to name if they don't. Lesson mistake detectors read this field instead of knowing about specific parts.

New *values* of an existing kind (another resistor value, LED color, battery type) are added as variants in `def.ts`, which is data only.

A **conformance test** runs over every registered folder: all three files present, kinds match, pin ids agree between def, model and visual, ratings are positive and finite, and the part simulates in a minimal test circuit without errors or NaNs.

**Adding a component, end to end:** create the folder, write the def, model and visual, add tests. No other file changes. Documented in `docs/adding-a-component.md` (Phase 2).

## Consequences
- ✅ Adding a part is local and reviewable; the conformance test catches incomplete parts.
- ✅ Works for both simple parts and complex ones (a microcontroller's folder also points at its board pin map in `mcu/boards/`).
- ⚠️ The `DeviceModel` interface must be general enough for future kinds; changes to it are ADR-worthy.
- ⚠️ Lessons reference `defId`s, so renaming a part folder or variant breaks lessons and saves; ids are treated as permanent and migrations handle any renames.
