# ADR-015: Save file and share link formats

- **Status:** Accepted (2026-12-16)
- **Date:** 2026-12-16
- **Requirements affected:** REQ-SAVE-004, 005, 007, 008, 009

## Context
Phase 6 keeps circuits in localStorage, exports and imports them as files, and shares them in a link of at most 2,000 characters. The format must be versioned with migrations, must say which board every position is on (always board 1 now) so multiple boards can come later without a migration, and links must hold about 100 parts and 100 wires with up to one bend each. There is no backend. The in-memory `CircuitDocument` (`schemaVersion: 1`) is used by every command, the renderer, the simulator and every lesson file.

## Options
**Where board numbers live**
1. Add a board to every `HoleKey` and point in the in-memory document now. Touches every command, the renderer, the simulator bridge and all lesson files, for a feature that isn't scheduled.
2. Keep the in-memory document as it is; the save format (version 2) carries board numbers, converted at the boundary. When multiple boards arrive, the in-memory model changes and the converter maps board numbers through; the file format already holds them.

**Link encoding**
1. The save JSON, deflated, base64url. Simple; about 20 parts fit.
2. A byte-oriented binary body (varints, numbered holes and variants, deltas, defaults left out), deflated, base64url. About 100 parts fit; one more codec to maintain.
3. A bit-packed body. Smallest, but deflate finds little to compress and the code is harder to read and fuzz.

**Variant numbers for links**
1. A `code` field on every variant in its part folder. Part folders stay self-contained, but authors must pick globally unique numbers by hand.
2. A central append-only table (`save/variantCodes.json`) maintained by a script, guarded by a lock file and tests. Imports no part folder.

## Decision
Board numbers live only in the file format (option 2). Links use the byte-oriented body (option 2), with CRC-32 to catch cut-off links and a link version separate from the save version, so either can change alone. Variant codes come from a central append-only table maintained by a script (option 2). A link is decoded into a version-2 save file and checked by the same validator as files. Bends and free body positions in links are rounded to 1/16 of a hole; files keep full precision. Links never re-route wires, so they don't depend on the router.

## Consequences
- **Easier:** no change to commands, renderer, simulator or lesson files; one validator for storage, files and links; adding boards later needs a converter change, not a migration; links survive router changes.
- **Harder:** two codecs (JSON and link) to keep exact, covered by property tests; a new part variant needs `npm run variant-codes` (a test says so); old link versions' decoders must be kept.
- **Revisit if:** the measured link size misses the target (switch to bit-packing for holes), or multiple boards arrive (the in-memory document gains board numbers; the converter stops forcing board 1).
