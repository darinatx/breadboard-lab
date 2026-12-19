/**
 * Central app store (ADR-004, ADR-005): the Phase 1 view slice, plus the Phase 3 editor and
 * simulation bridge (Phase 3 design §6). State changes only through actions.
 */
import {
  bodyRectsOf,
  circuitBoxes,
  domeAt,
  offBoardExtents,
  sideWithRoom,
} from '../render/layout.ts';
import { batch, computed, effect, signal } from '@preact/signals';
import { createBoard, DEFAULT_BOARD_SPEC, type BoardSpec } from '../board/board.ts';
import type { HoleKey } from '../board/keys.ts';
import { catalog as appCatalog, type Catalog } from '../catalog/index.ts';
import { connectedHoles } from '../circuit/connectivity.ts';
import { createEngine } from '../sim/engine.ts';
import { createInlineWorker, createSimHost, type SimHost } from '../worker/host.ts';
import { createEditor, type Allowance } from './editor.ts';
import { createLessonSession, type LessonSession } from './lessonSession.ts';
import { lessonContent, type LessonContent } from './lessonContent.ts';
import { createSimBridge } from './simBridge.ts';
import { createScopeStore } from './scope.ts';
import { createGroupInspect } from './groupInspect.ts';
import { createPins } from './pins.ts';
import { createCircuitLibrary } from './circuits.ts';
import { isShareFragment, linkFor, openFragment } from './shareLink.ts';
import type { SaveFileV2 } from '../save/format.ts';
import type { DetectedInput } from '../interact/wheel.ts';
import { lessonFrame } from '../lessons/frame.ts';
import {
  fit,
  fitRect,
  keepOnScreen,
  panBy,
  resize,
  reveal,
  toBoard,
  sceneBounds,
  slideClear,
  zoomAt,
  type Card,
  type Rect,
  type Scene,
  type Size,
  type Viewport,
} from '../render/viewport.ts';

/** localStorage key remembering that the controls tip was dismissed (REQ-BB-019). */
export const TIP_DISMISSED_KEY = 'bbl.tip.controls.dismissed';
export type PanelName = 'settings' | 'help' | 'circuits';
/** localStorage key for the sound mute setting (REQ-INS-009). */
export const MUTED_KEY = 'bbl.sound.muted';
/** localStorage key for the permanent-damage setting; '0' = off (REQ-FAIL-016). */
export const DAMAGE_ENABLED_KEY = 'bbl.damage.enabled';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface StoreOptions {
  catalog?: Catalog;
  /** Simulation host; defaults to an in-process engine (tests). The app passes the worker. */
  host?: SimHost;
  /** Lesson files and index; defaults to `content/lessons` (Phase 5). */
  lessons?: LessonContent;
  /** Wall-clock time and timers for point steps; tests pass a fake (design §10.5). */
  clock?: WallClock;
}

/** Wall-clock milliseconds and a one-shot timer that returns its cancel function. */
export interface WallClock {
  now(): number;
  setTimeout(f: () => void, ms: number): () => void;
}

const systemClock: WallClock = {
  now: () => Date.now(),
  setTimeout: (f, ms) => {
    const id = setTimeout(f, ms);
    return () => clearTimeout(id);
  },
};

export function createAppStore(storage: KeyValueStorage | null = null, options: StoreOptions = {}) {
  const catalog = options.catalog ?? appCatalog;
  // New parts skip damaged parts' ids (Phase 4 design §9).
  // Written by the lesson session, read by the editor (REQ-LES-010).
  const locked = signal<ReadonlySet<string>>(new Set());
  const allowance = signal<Allowance | null>(null);
  // The session is made after the editor; actions reach it once it exists.
  let session: LessonSession | null = null;
  // The oscilloscope panel (REQ-INS-021…023); its probes drop through the editor.
  const scope = createScopeStore();
  const editor = createEditor(catalog, undefined, {
    scopeProbe: (probe, hole) => scope.setProbe(probe, hole),
    reservedIds: () => Object.keys(sim.damage.peek()),
    locked: () => locked.value,
    allowance: () => allowance.value,
    onAction: (a) => session?.recordAction(a),
    bodyRects: (d) => [...bodyRectsOf(d, catalog).values()].flat(),
    bodySideFor: (d, defId, points) => sideWithRoom(d, catalog, defId, points),
    domeAt: (part) => domeAt(part, catalog),
    bodyRectsByPart: (d) => bodyRectsOf(d, catalog),
    onPaste: (inputs) => {
      for (const [id, values] of Object.entries(inputs))
        for (const [key, value] of Object.entries(values)) sim.setInput(id, key, value);
    },
  });
  const host = options.host ?? createSimHost(() => createInlineWorker(createEngine(catalog)));
  const sim = createSimBridge({
    catalog,
    host,
    doc: editor.doc,
    meter: editor.meterConfig,
    say: editor.say,
    generation: editor.generation,
    damageEnabled: storage?.getItem(DAMAGE_ENABLED_KEY) !== '0',
    scope: scope.config,
  });
  // The group inspector's rows, order and way back (REQ-INS-012…015).
  const groupInspect = createGroupInspect({ editor, catalog, sim });
  // The Sandbox's circuits (REQ-SAVE-001…003). `screenKind` follows the session's screen.
  const screenKind = signal<'list' | 'sandbox' | 'lesson'>('list');
  const circuits = createCircuitLibrary({
    storage,
    catalog,
    ...(options.clock
      ? {
          now: () => options.clock!.now(),
          setTimeout: (f: () => void, ms: number) => options.clock!.setTimeout(f, ms),
        }
      : {}),
    content: () => ({
      doc: editor.doc.peek(),
      inputs: sim.inputs.peek(),
      meter: { ...editor.meterConfig.peek() },
    }),
    changes: computed(() => [editor.doc.value, sim.inputs.value, editor.meterConfig.value]),
    load: (c) =>
      batch(() => {
        sim.setRunning(false);
        editor.resetDocument(c.doc);
        editor.setMeter(c.meter);
        sim.setInputs(c.inputs);
      }),
    active: computed(() => screenKind.value === 'sandbox'),
  });
  const content = options.lessons ?? lessonContent();
  /** Holes highlighted right now, for point steps (kept in step with highlightedHoles). */
  const shown = signal<readonly HoleKey[]>([]);
  let revealHoles: (points: readonly { x: number; y: number }[]) => void = () => {};
  const lessons = createLessonSession({
    catalog,
    editor,
    sim,
    storage,
    files: content.files,
    index: content.index,
    locked,
    allowance,
    shown,
    clock: options.clock ?? systemClock,
    reveal: (points) => revealHoles(points),
    sandbox: { open: () => circuits.openSandbox(), leave: () => circuits.saveNow() },
  });
  session = lessons;
  /** The middle of what the board area shows, in board units. */
  const viewCenter = () => toBoard(viewport.peek(), { x: area.peek().w / 2, y: area.peek().h / 2 });
  /** A shared link opened at start-up, waiting for the player's answer (REQ-SAVE-008). */
  const incoming = signal<{ ok: true; file: SaveFileV2 } | { ok: false; message: string } | null>(
    null,
  );
  const damagedParts = computed(() =>
    Object.keys(sim.damage.value).filter((id) => editor.doc.value.parts[id]),
  );
  effect(() => {
    screenKind.value = lessons.screen.value.kind;
  });
  const muted = signal(storage?.getItem(MUTED_KEY) === '1');
  /** Which instrument the phone's Instruments sheet shows (guidelines: Scope card). */
  const instrumentTab = signal<'meter' | 'scope'>('meter');
  /** Below 700 px on wide screens: whether the Instruments card shows (Phase 7a design §2.1). */
  const instrumentsCard = signal(false);
  /** Latest pointer position in board-area pixels during a drag (magnifier). */
  /** 'phone' below 600 px of shell width (design §10). */
  const layout = signal<'phone' | 'wide'>('wide');
  /** Pinned part cards (REQ-INS-024): 2 on wide screens, 1 on phones; never saved. */
  const pins = createPins({
    doc: editor.doc,
    generation: editor.generation,
    lessonId: computed(() => lessons.lesson.value?.id ?? null),
    layout,
  });
  /** Set on the first pointer or key press; sound waits for it (REQ-INS-009). */
  const gestured = signal(false);
  const pointer = signal<{ x: number; y: number; kind: 'mouse' | 'touch' } | null>(null);
  const boardSpec = signal<BoardSpec>(DEFAULT_BOARD_SPEC);
  const board = computed(() => createBoard(boardSpec.value));
  const area = signal<Size>({ w: 0, h: 0 });
  /**
   * Below 700 px on a wide screen, outside lessons: the meter and scope show in one
   * Instruments card (Phase 7a design §2.1). App sets it.
   */
  const instrumentsCardLayout = signal(false);
  /** The Meter card's height as App last measured it, px (Phase 7a design §2). */
  const meterCardHeight = signal(268);
  /** The instrument cards floating on the board area now (Phase 7a design §2). */
  const openCards = computed<readonly Card[]>(() => {
    if (layout.value !== 'wide') return [];
    if (instrumentsCardLayout.value) return instrumentsCard.value ? ['instruments'] : [];
    const out: Card[] = [];
    if (scope.state.value.open) out.push('scope');
    if (editor.meter.value.mode !== 'off') out.push('meter');
    return out;
  });
  /** What the open cards must not hide: parts, wires, placed probes, a step's marked holes. */
  const circuitNow = () => {
    const sc = scope.state.peek();
    const m = editor.meter.peek();
    return circuitBoxes(
      editor.doc.peek(),
      catalog,
      [
        ...(sc.open
          ? ([
              ['ch1', sc.channels[0].probe],
              ['ch2', sc.channels[1].probe],
              ['ground', sc.ground],
            ] as const)
          : []),
        ...(m.mode !== 'off'
          ? ([
              ['red', m.red],
              ['black', m.black],
            ] as const)
          : []),
      ],
      lessons.marks.peek().holes,
    );
  };
  /**
   * The board plus each part and wire drawn off it: what Fit shows and panning reaches
   * (REQ-BB-011; Phase 7a design §2).
   */
  let lastScene: Scene | null = null;
  const scene = computed<Scene>(() => {
    const b = sceneBounds(offBoardExtents(editor.doc.value, catalog));
    // Same boxes, same object: edits that don't move anything off the board don't refit the view.
    const l = lastScene;
    if (l && JSON.stringify(l) === JSON.stringify(b)) return l;
    return (lastScene = b);
  });
  const viewport = signal<Viewport>(fit(area.value));
  const hasNavigated = signal(false);
  /**
   * A home view (load, Fit, a lesson, the scene growing) not yet seen through an area
   * change: a panel opening with it gets the view refitted; the player's next touch,
   * click or key clears it (REQ-BB-011).
   */
  let homePending = true;
  /** The board area's last top-left on the page. */
  let origin: { left: number; top: number } | null = null;
  /** A lesson's working area: the view fits it until the player navigates (design §5.6). */
  const frame = signal<Rect | null>(null);
  /** `v` slid so the circuit clears the open instrument cards (design §2). */
  const slid = (v: Viewport, size: Size) =>
    slideClear(v, size, circuitNow(), openCards.peek(), scene.peek(), {
      meter: meterCardHeight.peek(),
    });
  const home = (size: Size) =>
    slid(
      frame.peek()
        ? fitRect(size, frame.peek()!, undefined, scene.peek())
        : fit(size, undefined, scene.peek()),
      size,
    );
  // Until the player navigates, the view follows the scene, e.g. when a body is moved off the board.
  effect(() => {
    const s = scene.value; // subscribes; home() reads it with peek()
    if (s && !hasNavigated.peek()) {
      viewport.value = home(area.peek());
      homePending = true;
    }
  });
  // An instrument card opening or closing (design §2). A view nobody moved is a home view: it
  // slides clear of the cards, or back when they close. A view the player moved slides clear
  // when a card opens and stays where it is when one closes.
  let cardsWas = openCards.peek();
  /** A card opened and the player hasn't acted since: its measured height may still arrive. */
  let slidePending = false;
  const slideAgain = () => {
    if (!hasNavigated.peek()) {
      viewport.value = home(area.peek());
      homePending = true;
    } else viewport.value = slid(viewport.peek(), area.peek());
  };
  effect(() => {
    const cards = openCards.value;
    const opened = cards.some((c) => !cardsWas.includes(c));
    const closed = cardsWas.some((c) => !cards.includes(c));
    cardsWas = cards;
    if (opened) slidePending = true;
    if (opened || (closed && !hasNavigated.peek())) slideAgain();
  });
  // The Meter card's first measurement after it opens (touch-sized controls make it taller).
  effect(() => {
    void meterCardHeight.value; // subscribes
    if (slidePending && openCards.peek().includes('meter')) slideAgain();
  });
  // A lesson step marked by opening the card (e.g. "Open the multimeter" done): its holes count.
  effect(() => {
    void lessons.marks.value; // subscribes
    if (slidePending && openCards.peek().length > 0) slideAgain();
  });
  const hoveredHole = signal<HoleKey | null>(null);
  const detectedInput = signal<DetectedInput | null>(null);
  /** The one open Settings or Help panel (REQ-UI-005); Help opens on the first visit. */
  const panel = signal<PanelName | null>(
    storage?.getItem(TIP_DISMISSED_KEY) !== '1' ? 'help' : null,
  );
  const tipOpen = computed(() => panel.value === 'help');
  const settingsOpen = computed(() => panel.value === 'settings');
  const openPanel = (p: PanelName | null) => {
    if (panel.peek() === 'help' && p !== 'help') storage?.setItem(TIP_DISMISSED_KEY, '1');
    if (p) editor.openSheet(null);
    panel.value = p;
  };
  // A lesson opens framed on its working area; leaving it shows the whole board (design §5.6).
  let framedLesson: string | null = null;
  effect(() => {
    const l = lessons.lesson.value;
    if ((l?.id ?? null) === framedLesson) return;
    framedLesson = l?.id ?? null;
    batch(() => {
      // Lessons don't offer the scope yet (Phase 7a2 adds it): starting one closes it.
      if (l) {
        scope.close();
        instrumentTab.value = 'meter';
      }
      frame.value = l ? lessonFrame(l) : null;
      hasNavigated.value = false;
      viewport.value = home(area.peek());
      homePending = true;
    });
  });
  // Opening a phone sheet closes any panel, so the two never stack.
  effect(() => {
    if (editor.sheet.value !== null && panel.peek() !== null) openPanel(null);
  });

  const highlightedHoles = computed<readonly HoleKey[]>(() => {
    const h = hoveredHole.value;
    if (h === null) return [];
    // Board strips plus wires (REQ-INT-016).
    return connectedHoles(board.value, editor.doc.value, h);
  });
  effect(() => {
    shown.value = highlightedHoles.value;
  });
  // A step's markers pan into view, without zoom; on a phone the open sheet covers the
  // lower half of the board (design §10.6).
  revealHoles = (points) => {
    const a = area.peek();
    const sheetOpen = layout.peek() === 'phone' && editor.sheet.peek() !== null;
    const visible = sheetOpen ? { w: a.w, h: a.h / 2 } : a;
    viewport.value = reveal(viewport.peek(), a, visible, points, scene.peek());
  };

  const center = () => ({ x: area.value.w / 2, y: area.value.h / 2 });

  return {
    catalog,
    editor,
    sim,
    groupInspect,
    /** Pushbuttons latched down by a double press (REQ-INS-004); see `interact/actuate.ts`. */
    latched: signal<ReadonlySet<string>>(new Set()),
    lessons,
    circuits,
    incoming,
    /** Reads a `#c…` fragment; true when it was one (the caller then clears the hash). */
    async openLink(hash: string): Promise<boolean> {
      if (!isShareFragment(hash)) return false;
      const r = await openFragment(hash, catalog);
      incoming.value = r.ok ? { ok: true, file: r.value } : { ok: false, message: r.error.message };
      return true;
    },
    /** Open: adds the shared circuit to the library and shows it in the Sandbox. */
    acceptIncoming() {
      const v = incoming.peek();
      incoming.value = null;
      if (!v?.ok) return;
      lessons.openSandbox();
      circuits.add(v.file);
    },
    dismissIncoming() {
      incoming.value = null;
    },
    /** The open circuit's share link, or why there isn't one (REQ-SAVE-008). */
    async shareLink(base: string) {
      const f = circuits.currentFile();
      if (!f) return null;
      return linkFor(f, catalog, base);
    },
    muted,
    pins,
    scope,
    instrumentsCardLayout,
    meterCardHeight,
    openCards,
    instrumentTab,
    instrumentsCard,
    /** The phone's Instruments sheet: Meter or Scope. Choosing Scope opens it; both stay live. */
    showInstrument(tab: 'meter' | 'scope') {
      batch(() => {
        instrumentTab.value = tab;
        if (tab === 'scope') scope.open();
      });
    },
    pointer,
    layout,
    gestured,
    /** Inspect the group: on a phone, open the inspector sheet (wide screens show it anyway). */
    inspectGroup() {
      if (layout.value === 'phone') editor.openSheet('inspector');
    },
    /** Inspect: select, and on a phone open the inspector sheet. */
    inspect(sel: { kind: 'part' | 'wire'; id: string }) {
      editor.select(sel);
      if (layout.value === 'phone') editor.openSheet('inspector');
    },
    setDamageEnabled(on: boolean) {
      sim.setDamageEnabled(on);
      storage?.setItem(DAMAGE_ENABLED_KEY, on ? '1' : '0');
    },
    /** Replace a damaged part (REQ-FAIL-015); its cards go away. Returns the new id. */
    /** Replace a damaged part; stops a running simulation first (REQ-FAIL-015). */
    replacePart(partId: string): string | null {
      if (!editor.doc.peek().parts[partId]) return null;
      if (sim.running.peek()) sim.setRunning(false);
      return batch(() => {
        const id = editor.replace(partId);
        if (id !== null) {
          sim.dropFailures(partId);
          lessons.partReplaced(partId, id);
          // The pin follows the new part, as the selection does.
          pins.rename(partId, id);
        }
        return id;
      });
    },
    /** Damaged parts still on the board (REQ-SBX-003). */
    damagedParts,
    /** Repair all: replaces every damaged part in one undoable edit; stops a running simulation
     * first, as Replace does (REQ-SBX-003, REQ-FAIL-015). Returns the new ids. */
    repairAll(): string[] {
      const ids = damagedParts.peek();
      if (ids.length === 0) return [];
      if (sim.running.peek()) sim.setRunning(false);
      return batch(() => {
        const replaced = editor.repairAll(ids);
        for (const [old, id] of Object.entries(replaced)) {
          sim.dropFailures(old);
          lessons.partReplaced(old, id);
          pins.rename(old, id);
        }
        return Object.values(replaced);
      });
    },
    /** Copy, cut and duplicate carry switch states (REQ-INT-023). */
    copy: () => editor.copy(sim.inputs.peek()),
    cut: () => editor.cut(sim.inputs.peek()),
    duplicate: (at?: { x: number; y: number }) =>
      editor.duplicate(sim.inputs.peek(), at ?? viewCenter()),
    /** Paste mode, the ghost starting in the middle of the view (REQ-INT-023). */
    startPaste: (at?: { x: number; y: number }) => editor.startPaste(at ?? viewCenter()),
    setMuted(on: boolean) {
      muted.value = on;
      storage?.setItem(MUTED_KEY, on ? '1' : '0');
    },
    boardSpec,
    board,
    area,
    scene,
    viewport,
    hasNavigated,
    hoveredHole,
    highlightedHoles,
    detectedInput,
    panel,
    tipOpen,
    settingsOpen,

    setSplitRails(on: boolean) {
      boardSpec.value = { ...boardSpec.value, splitRails: on };
      editor.setBoard({ ...editor.doc.value.board, splitRails: on });
    },
    /**
     * The board area's size; `change` says where it now starts on the page and whether the
     * window itself resized. Without it, it's treated as a window resize (REQ-BB-011).
     */
    setArea(size: Size, change?: { left: number; top: number; windowResized: boolean }) {
      const old = area.value;
      const was = origin;
      if (change) origin = { left: change.left, top: change.top };
      if (old.w === size.w && old.h === size.h) return;
      const panel = change !== undefined && !change.windowResized && was !== null;
      batch(() => {
        if (panel && !homePending && old.w > 0 && old.h > 0)
          viewport.value = keepOnScreen(
            viewport.value,
            size,
            { x: change.left - was.left, y: change.top - was.top },
            scene.value,
          );
        else
          viewport.value = hasNavigated.value
            ? resize(viewport.value, old, size, true, scene.value)
            : home(size);
        area.value = size;
      });
    },
    /** The player touched, clicked or typed: a pending home view is now settled. */
    interacted() {
      homePending = false;
      slidePending = false;
    },
    applyViewport(v: Viewport) {
      batch(() => {
        viewport.value = v;
        hasNavigated.value = true;
        homePending = false;
        slidePending = false;
      });
    },
    /** Whole board (REQ-BB-011), slid clear of open instrument cards; clears a lesson's frame. */
    fitView() {
      batch(() => {
        frame.value = null;
        viewport.value = home(area.value);
        hasNavigated.value = false;
        homePending = true;
      });
    },
    zoomBy(factor: number) {
      this.applyViewport(zoomAt(viewport.value, factor, center(), area.value, scene.value));
    },
    panView(dx: number, dy: number) {
      this.applyViewport(panBy(viewport.value, dx, dy, area.value, scene.value));
    },
    setHover(h: HoleKey | null) {
      hoveredHole.value = h;
    },
    setDetectedInput(input: DetectedInput) {
      // A touch device stays "touch"; otherwise the latest evidence wins.
      if (detectedInput.value !== 'touch') detectedInput.value = input;
    },
    openPanel,
    openTip() {
      openPanel('help');
    },
    dismissTip() {
      storage?.setItem(TIP_DISMISSED_KEY, '1');
      if (panel.peek() === 'help') panel.value = null;
    },
    setSettingsOpen(open: boolean) {
      if (open) openPanel('settings');
      else if (panel.peek() === 'settings') panel.value = null;
    },
  };
}

export type AppStore = ReturnType<typeof createAppStore>;
