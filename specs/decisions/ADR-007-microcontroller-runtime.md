# ADR-007: Microcontrollers — block programs compiled to an IR, run by a sim-time VM

- **Status:** Accepted (2026-12-14)
- **Date:** 2026-12-14
- **Requirements affected:** REQ-MCU (all), REQ-SIM (co-simulation), REQ-FAIL (pin damage), REQ-SAVE (programs in saves)

## Context
Players should program a microcontroller on the breadboard with drag-and-drop blocks now, and with Arduino-style C++ in the future. There is no backend, so everything must run in the browser. The program must interact with the realistic analog circuit (an LED on a pin with no resistor should overload the pin), must run in simulated time so pause, step and the speed slider work, and must never freeze the app, even with an infinite loop.

## Options for running programs
1. **Translate blocks to JavaScript and `eval` it** in the worker. Fast to build, but a `while(true){}` hangs the worker, and pausing mid-program or tying `delay()` to sim time needs awkward code rewriting.
2. **Compile blocks to a small IR and interpret it in a VM** with a cost per instruction in sim time. Full control over time, budget and stepping.
3. **Emulate a real chip (AVR) running machine code.** Most authentic, and the natural fit for real Arduino C++, but blocks would need a C compiler toolchain in the browser.

## Options for the block editor
- **Blockly** (Apache-2.0): mature, touch support, generates code views, customizable blocks.
- Custom editor: full design control, large effort.

## Decision
- **Editor:** Blockly, with a custom block set and theme, opened as a full-screen sheet on phones. Below the blocks, a read-only code view shows the program as simple Arduino-like text, which prepares players for C++ later.
- **Runtime:** option 2. Blocks compile to a compact, typed **IR** (stack-based instructions: pin I/O, arithmetic, comparisons, jumps, waits, serial print). The **VM** in `src/mcu/vm/`:
  - Charges each instruction a fixed sim-time cost (≈ 1 µs, roughly matching a 16 MHz chip running interpreted code); `wait(ms)` consumes sim time without executing.
  - Runs with an **instruction budget per analog timestep**, so a busy loop only advances time; it can't stall the worker.
  - Is stepped by `sim/cosim/` through a `DigitalDevice` interface: `advanceTo(t)`, `readPins(levels, adc)`, `pinChanges()`.
  - Reports runtime errors (e.g. divide by zero, invalid pin) as diagnostics on the board's serial monitor; it never throws out of the worker.
- **Board:** a generic Uno-like board (`parts/mcu-uno/`) with a pin map in `mcu/boards/uno.ts`: 14 digital pins (6 PWM), 6 analog inputs, 5 V / 3.3 V / GND, onboard LED on pin 13, ~25 Ω output drive, ~35 kΩ pull-ups, 20 mA recommended / 40 mA absolute max per pin, 200 mA total.
- **Programs are saved in the circuit document** as `{ language: 'blocks', workspace, ir }`. The IR is regenerated from the workspace on load and the stored copy is a cache.

### The seam for Arduino-style C++ later
The `DigitalDevice` interface and the IR are both stable seams:
- **Route A:** an in-browser compiler for an Arduino-like subset of C++ that emits the same IR. No backend, moderate effort, the code view's text becomes editable.
- **Route B:** an AVR emulator (e.g. the MIT-licensed avr8js) implementing `DigitalDevice` directly, running real compiled firmware. Needs an in-browser C++ toolchain (large WebAssembly download) since there's no server. Chosen in a future ADR when that work is scheduled.

## Consequences
- ✅ Infinite loops, pause/step and speed control all work by construction.
- ✅ The analog engine stays unaware of programs; the microcontroller is a part folder plus a `DigitalDevice`.
- ✅ Both future C++ routes fit without touching the analog engine.
- ⚠️ Interpreted timing is approximate, not cycle-accurate. Fine for blinking, buttons, PWM and sensors; not for bit-banged protocols (out of scope).
- ⚠️ Blockly adds ~200 KB (gzipped) to the bundle; it's loaded lazily the first time a player opens the block editor.
- ⚠️ Mixed-signal stepping forces small timesteps while PWM is active; performance is measured in Phase 8 and Phase 9.
