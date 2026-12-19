/** App shell and layout (Phase 1 design §8, Phase 3 design §10; REQ-MOB-001, 008, 009). */
import { batch } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { BoardSvg } from '../render/BoardSvg.tsx';
import type { AppStore } from '../store/appStore.ts';
import { BottomSheet } from './BottomSheet.tsx';
import {
  ContextMenu,
  SelectionToolbar,
  DamageButton,
  HistoryButtons,
  MeterButton,
  Notice,
  PasteButton,
  PhoneToolbar,
  RepairAllButton,
  RunControls,
  RunPill,
  ScopeButton,
  SelectButton,
  Toast,
  WireButton,
} from './controls.tsx';
import { CircuitDialogs, CircuitMenu, importFile } from './Circuits.tsx';
import { HoleReadout } from './HoleReadout.tsx';
import { Inspector } from './Inspector.tsx';
import { inspectorSide, type Box } from './inspectorSide.ts';
import { groupBoardBox, screenBox } from './selectionToolbar.ts';
import { bodyRectsOf } from '../render/layout.ts';
import { Multimeter } from './Multimeter.tsx';
import { Oscilloscope } from './Oscilloscope.tsx';
import { PinnedCardsView, PinStrip } from './PinnedCards.tsx';
import { fitPinned } from './pinFit.ts';
import { placingText } from './placingText.ts';
import { PartsBin } from './PartsBin.tsx';
import { FailureCard } from './FailureCard.tsx';
import { useFailSounds } from './useFailSounds.ts';
import { PanelButton, PanelHost } from './Settings.tsx';
import { Icon } from './kit/icons.tsx';
import { ZoomControls } from './ZoomControls.tsx';
import { ConfirmDialog } from './lesson/ConfirmDialog.tsx';
import { CompletionDialog, LessonIntro } from './lesson/LessonDialogs.tsx';
import { LessonList } from './lesson/LessonList.tsx';
import { LessonPanel } from './lesson/LessonPanel.tsx';
import { LessonStrip } from './lesson/LessonStrip.tsx';
import { MistakeCard } from './lesson/MistakeCard.tsx';
import { Panel, Segmented } from './kit/kit.tsx';
import { HEADER_FULL_MIN, headerExtras, instrumentsCard } from './runStatus.ts';

const PHONE_MAX = 599;
/** The inspector stack never shrinks below this to clear a card under it (px). */
const STACK_MIN = 120;

interface ReadoutPlace {
  left: number;
  bottom: number;
  maxWidth: number;
}

/**
 * The phone's Instruments sheet: Meter / Scope. Both stay mounted and live (the meter keeps its
 * beep); the segment only chooses which one shows (Phase 7a design §8 Q2).
 */
function InstrumentsSheet(props: { store: AppStore }) {
  const { store } = props;
  const tab = store.instrumentTab.value;
  const scopeOpen = store.scope.state.value.open;
  return (
    <div class="instruments">
      <Segmented
        label="Instrument"
        options={[
          { value: 'meter', label: 'Meter' },
          { value: 'scope', label: 'Scope' },
        ]}
        value={tab}
        onChange={(t) => store.showInstrument(t)}
      />
      <div hidden={tab !== 'meter'}>
        <Multimeter store={store} bare />
      </div>
      {(scopeOpen || tab === 'scope') && (
        <div hidden={tab !== 'scope'}>
          <Oscilloscope store={store} bare />
        </div>
      )}
    </div>
  );
}
/** The parts panel starts open from this shell width (design §10: collapsible). */
const BIN_OPEN_MIN = 1024;

/** The lesson list, or the workbench for a lesson or free build (REQ-LES-009). */
export function App(props: { store: AppStore }) {
  const { store } = props;
  useFailSounds(store);
  return (
    <>
      {store.lessons.screen.value.kind === 'list' ? (
        <LessonList store={store} />
      ) : (
        <Workbench store={store} />
      )}
      <CircuitDialogs store={store} />
    </>
  );
}

function Workbench(props: { store: AppStore }) {
  const { store } = props;
  const areaRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  // Start from the window width so the first paint already has the right panels.
  const [shellWidth, setShellWidth] = useState(() =>
    typeof window === 'undefined' ? 0 : window.innerWidth,
  );
  const [binPref, setBinPref] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    const el = areaRef.current;
    const shell = shellRef.current;
    if (!el || !shell) return;
    // A size change with the window unchanged is a panel opening or closing (REQ-BB-011).
    let win = { w: -1, h: -1 };
    const measure = () => {
      const now = { w: window.innerWidth, h: window.innerHeight };
      const r = el.getBoundingClientRect();
      store.setArea(
        { w: el.clientWidth, h: el.clientHeight },
        { left: r.left, top: r.top, windowResized: now.w !== win.w || now.h !== win.h },
      );
      win = now;
      store.layout.value = shell.clientWidth <= PHONE_MAX ? 'phone' : 'wide';
      setShellWidth(shell.clientWidth);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(shell);
    const unlock = () => (store.gestured.value = true);
    const interacted = () => store.interacted();
    window.addEventListener('pointerdown', interacted, { capture: true });
    window.addEventListener('keydown', interacted, { capture: true });
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('pointerdown', interacted, { capture: true });
      window.removeEventListener('keydown', interacted, { capture: true });
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [store]);

  const phone = store.layout.value === 'phone';
  const sel = store.editor.selection.value;
  // A group shows in the inspector too (REQ-INS-012); `sel` is null then.
  const group = store.editor.group.value;
  const inspecting = sel !== null || group !== null;
  // Wide: pinned cards stack under the inspector, on its side (REQ-INS-024).
  const pinCount = store.pins.ids.value.length;
  const stacked = !phone && (inspecting || pinCount > 0);
  const stackRef = useRef<HTMLDivElement>(null);
  const [side, setSide] = useState<'left' | 'right'>('right');
  const [leftX, setLeftX] = useState(12);
  const [rightX, setRightX] = useState(12);
  const [confirmExit, setConfirmExit] = useState(false);
  const lessons = store.lessons;
  const lesson = lessons.lesson.value;
  // Opening a lesson or free build resets the bin to its default for the window (REQ-INT-001).
  const lessonId = lesson?.id ?? null;
  useLayoutEffect(() => setBinPref(null), [lessonId]);
  // Below 700 px a wide Sandbox shows its instruments in one card (Phase 7a design §2.1). It
  // opens when that layout starts with an instrument in use and when one is turned on there,
  // showing that one, so a live display never hides.
  const card = instrumentsCard(shellWidth, phone, !!lesson);
  // Which instrument cards float on the board, so the view slides clear of them (design §2).
  useLayoutEffect(() => void (store.instrumentsCardLayout.value = card), [card]);
  const meterLive = store.editor.meter.value.mode !== 'off';
  const scopeLive = store.scope.state.value.open;
  const live = useRef({ card: false, meter: false, scope: false });
  useLayoutEffect(() => {
    const was = live.current;
    live.current = { card, meter: meterLive, scope: scopeLive };
    if (!card) return;
    const scopeOn = scopeLive && (!was.card || !was.scope);
    const meterOn = meterLive && (!was.card || !was.meter);
    if (!scopeOn && !meterOn) return;
    batch(() => {
      store.instrumentsCard.value = true;
      store.instrumentTab.value = scopeOn ? 'scope' : 'meter';
    });
  }, [card, meterLive, scopeLive]);
  // Re-check on view and document changes too (reading the signals subscribes).
  const view = store.viewport.value;
  const editedDoc = store.editor.doc.value;
  // The meter card never covers a marked hole: it moves top-right when bottom-right would
  // (REQ-LES-021; guidelines: Meter card). The view itself is left alone.
  const marks = lessons.marks.value;
  const meterRef = useRef<HTMLDivElement>(null);
  const [meterTop, setMeterTop] = useState(false);
  useLayoutEffect(() => {
    const card = meterRef.current;
    const area = areaRef.current;
    if (!card || !area) return setMeterTop(false);
    // The marked hole: the ring's centre (steady while the ring pulses) and an 8 px margin.
    const rings = [...area.querySelectorAll('.lesson-marker__ring')].map((r) => {
      const b = r.getBoundingClientRect();
      const x = b.left + b.width / 2;
      const y = b.top + b.height / 2;
      return { left: x - 8, right: x + 8, top: y - 8, bottom: y + 8 };
    });
    if (rings.length === 0) return setMeterTop(false);
    const a = area.getBoundingClientRect();
    const zoom = area.querySelector('.zoom-float')?.getBoundingClientRect();
    const gap = a.right - card.getBoundingClientRect().right;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const x0 = a.right - gap - w;
    const bottomTop = a.bottom - gap - h;
    const topTop = (zoom ? zoom.bottom : a.top) + gap;
    const covers = (top: number) =>
      rings.some((r) => r.left < x0 + w && r.right > x0 && r.top < top + h && r.bottom > top);
    setMeterTop(covers(bottomTop) && !covers(topTop));
  }, [marks, view, store.editor.meter.value.mode, phone]);
  // The scope card holds the bottom-left, never over the meter: where the two don't fit side
  // by side it sits above the meter. The hole readout moves beside or above it (guidelines:
  // Scope card, Status pill).
  const scopeOpen = store.scope.state.value.open;
  const scopeRef = useRef<HTMLDivElement>(null);
  const [scopeAt, setScopeAt] = useState({ bottom: 12, maxHeight: 600 });
  const [readoutAt, setReadoutAt] = useState<ReadoutPlace | null>(null);
  useLayoutEffect(() => {
    const area = areaRef.current;
    const scopeCard = scopeRef.current;
    if (phone || !scopeOpen || !area || !scopeCard) return setReadoutAt(null);
    const place = () => {
      const a = area.getBoundingClientRect();
      const gap = 12;
      const w = scopeCard.offsetWidth;
      const meter = meterRef.current?.getBoundingClientRect();
      const meterLow = meter && meter.bottom > a.top + a.height / 2;
      let bottom = gap;
      if (meter && meterLow && a.left + gap + w + gap > meter.left)
        bottom = a.bottom - meter.top + gap;
      // Clear of the zoom buttons and the status corner at the top.
      const maxHeight = Math.max(0, a.height - bottom - (gap + 44 + gap));
      setScopeAt((o) =>
        o.bottom === bottom && o.maxHeight === maxHeight ? o : { bottom, maxHeight },
      );
      const h = Math.min(scopeCard.offsetHeight, maxHeight);
      const besideRight =
        meter && meterLow && bottom === gap ? meter.left - a.left - gap : a.width - gap;
      const left = gap + w + gap;
      const next: ReadoutPlace =
        besideRight - left >= 200
          ? { left, bottom: gap, maxWidth: besideRight - left }
          : { left: gap, bottom: bottom + h + gap, maxWidth: a.width - 2 * gap };
      setReadoutAt((o) =>
        o && o.left === next.left && o.bottom === next.bottom && o.maxWidth === next.maxWidth
          ? o
          : next,
      );
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(area);
    ro.observe(scopeCard);
    if (meterRef.current) ro.observe(meterRef.current);
    return () => ro.disconnect();
  }, [phone, card, scopeOpen, store.editor.meter.value.mode !== 'off', meterTop]);
  // Dragging draws a preview in place of the item, so measure once the drag ends.
  const dragging = store.editor.drag.value !== null;
  useLayoutEffect(() => {
    const stack = stackRef.current;
    const area = areaRef.current;
    const shell = stack?.offsetParent;
    if (!stacked || dragging || !stack || !area || !(shell instanceof HTMLElement)) return;
    const sh = shell.getBoundingClientRect();
    const a = area.getBoundingClientRect();
    const w = stack.offsetWidth;
    const top = sh.top + stack.offsetTop;
    const bottom = top + stack.offsetHeight;
    // The board area's right edge: a docked lesson panel sits beyond it.
    const right = { left: a.right - 12 - w, right: a.right - 12, top, bottom };
    const left = { left: a.left + 12, right: a.left + 12 + w, top, bottom };
    setLeftX(a.left - sh.left + 12);
    setRightX(sh.right - a.right + 12);
    setSide(inspectorSide(selectionBox(a), right, left));
  }, [sel, group, view, editedDoc, dragging, phone, lesson, stacked, pinCount]);
  /** The selection on screen: the one item as drawn, or the group's box (Phase 6b §5.7). */
  function selectionBox(a: DOMRect): Box | null {
    if (sel) {
      const attr = sel.kind === 'part' ? 'data-part-id' : 'data-wire-id';
      const el = document.querySelector(`svg.board [${attr}="${sel.id}"]:not([data-ghost])`);
      return el ? el.getBoundingClientRect() : null;
    }
    if (!group) return null;
    const box = groupBoardBox(editedDoc, group, bodyRectsOf(editedDoc, store.catalog));
    if (!box) return null;
    const b = screenBox(view, box);
    return {
      left: b.left + a.left,
      right: b.right + a.left,
      top: b.top + a.top,
      bottom: b.bottom + a.top,
    };
  }
  const meterOn = store.editor.meter.value.mode !== 'off';
  // The Meter card's height, so the board slides clear of it as drawn (Phase 7a design §2).
  useLayoutEffect(() => {
    const el = meterRef.current;
    if (phone || card || !meterOn || !el) return;
    const ro = new ResizeObserver(() => (store.meterCardHeight.value = el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phone, card, meterOn]);
  const touch = phone || store.detectedInput.value === 'touch';
  const placing = store.editor.tool.value;
  const placingEntry = placing.kind === 'placing' ? store.catalog.variant(placing.defId) : null;
  const placingDef = placingEntry?.ok ? placingEntry.value.def : null;
  const binOpen = binPref ?? shellWidth >= BIN_OPEN_MIN;
  // A Settings or Help panel takes the right edge; the inspector moves aside (guidelines §4).
  const shownSide = store.panel.value ? 'left' : side;
  // The inspector stack ends above a card at the bottom of its side (the meter, Instruments or
  // scope card), so floating panels never overlap (guidelines §4); the inspector scrolls. Without
  // one it ends a gap above the board area's bottom. Always in px, so the pinned cards' fit can
  // read it (`pinFit.ts`).
  const [stackMax, setStackMax] = useState<number | null>(null);
  useLayoutEffect(() => {
    const stack = stackRef.current;
    const area = areaRef.current;
    if (!stacked || !stack || !area) return setStackMax(null);
    const place = () => {
      const s = stack.getBoundingClientRect();
      let limit = area.getBoundingClientRect().bottom - 12;
      for (const el of [meterRef.current, scopeRef.current]) {
        if (!el?.isConnected || el.classList.contains('meter-float--top')) continue;
        const r = el.getBoundingClientRect();
        if (r.left < s.right && s.left < r.right) limit = Math.min(limit, r.top - 12);
      }
      const next = Math.max(STACK_MIN, Math.floor(limit - s.top));
      setStackMax((o) => (o === next ? o : next));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(area);
    if (meterRef.current) ro.observe(meterRef.current);
    if (scopeRef.current) ro.observe(scopeRef.current);
    return () => ro.disconnect();
  }, [
    stacked,
    shownSide,
    leftX,
    rightX,
    meterOn,
    scopeOpen,
    card,
    store.instrumentsCard.value,
    meterTop,
    scopeAt.bottom,
    sel,
    group,
  ]);
  // Wide: the inspector card gets its full height first; the pinned cards show in full below it
  // when they fit the rest of the column, else all as rows (guidelines: Pinned card; design §5.9).
  // Before paint, and again when the inspector's content, the board area, the meter card or a
  // pinned card changes size.
  const pinIds = store.pins.ids.value;
  const running = store.sim.running.value;
  const damage = store.sim.damage.value;
  useLayoutEffect(() => {
    const stack = stackRef.current;
    if (!stacked || !stack || pinIds.length === 0) return;
    const fit = () => void fitPinned(stack);
    fit();
    const ro = new ResizeObserver(fit);
    const inspector = stack.querySelector(':scope > .side--inspector');
    for (const el of [
      areaRef.current,
      meterRef.current,
      ...(inspector ? [...inspector.children] : []),
      ...stack.querySelectorAll(':scope > .pinned-cards > .pinned'),
    ])
      if (el) ro.observe(el);
    void document.fonts?.ready.then(() => stack.isConnected && fit());
    return () => ro.disconnect();
  }, [stacked, stackMax, pinIds, sel, group, running, damage, shownSide]);
  // Steps lessons: whether the parts bin shows, and on phones the lesson sheet opens for a
  // step that needs Next or shows a figure (design §10.6).
  const binShowing = phone ? store.editor.sheet.value === 'bin' : binOpen;
  useEffect(() => lessons.setBinOpen(binShowing), [binShowing]);
  const stepId = lessons.step.value?.id;
  const introOpen = lessons.introOpen.value;
  useEffect(() => {
    const g = lessons.step.peek();
    if (!phone || introOpen || !g || !(g.check.kind === 'info' || g.figure)) return;
    store.editor.openSheet('lesson');
  }, [stepId, phone, introOpen]);
  // Damage, Repair all and Paste leave the header as it narrows (guidelines §4).
  const extras = headerExtras(shellWidth, !!lesson);

  return (
    <div
      class={`shell${inspecting && !phone ? ' shell--inspecting' : ''}${lesson ? ' shell--lesson' : ''}`}
      ref={shellRef}
    >
      <header class="bar">
        <button
          type="button"
          class="button button--ghost bar__back"
          data-testid="back-to-lessons"
          onClick={() =>
            lesson && lessons.dirty.value ? setConfirmExit(true) : lessons.showList()
          }
        >
          <Icon name="back" />
          <span class="button__text">Lessons</span>
        </button>
        {lesson ? (
          <h1 class="bar__title" data-testid="bar-title">
            {lesson.title}
          </h1>
        ) : (
          <CircuitMenu store={store} simulation={phone || shellWidth < HEADER_FULL_MIN} />
        )}
        <div class="bar__tools wide-only" role="toolbar" aria-label="Building tools">
          <div class="bar__group" role="group" aria-label="Build">
            <button
              type="button"
              class="button"
              aria-pressed={binOpen}
              aria-controls="parts-panel"
              data-testid="parts-toggle"
              onClick={() => setBinPref(!binOpen)}
            >
              <Icon name="plus" />
              <span class="button__text">Parts</span>
            </button>
            <WireButton store={store} />
            <SelectButton store={store} />
            <MeterButton store={store} card={card} />
            {extras.scope && <ScopeButton store={store} />}
          </div>
          <div class="bar__group" role="group" aria-label="Run">
            <RunControls store={store} width={shellWidth} lesson={!!lesson} />
            {extras.damage && <DamageButton store={store} />}
            {extras.repairAll && <RepairAllButton store={store} />}
          </div>
          <div class="bar__group" role="group" aria-label="Edit">
            <HistoryButtons store={store} />
            {extras.paste && <PasteButton store={store} />}
          </div>
        </div>
        <div class="bar__actions">
          <PanelButton store={store} name="help">
            <Icon name="help" />
            <span class="button__text">Help</span>
          </PanelButton>
          <PanelButton store={store} name="settings">
            <Icon name="settings" />
            <span class="button__text">Settings</span>
          </PanelButton>
        </div>
      </header>
      <aside class="side side--bin wide-only" id="parts-panel" aria-label="Parts" hidden={!binOpen}>
        <h2 class="side__title">Parts</h2>
        <PartsBin store={store} />
      </aside>
      <main class="stage">
        {lesson && phone && <LessonStrip store={store} />}
        <div
          class="board-area"
          ref={areaRef}
          data-testid="board-area"
          {...(lesson
            ? {}
            : {
                onDragOver: (ev: DragEvent) => {
                  if (ev.dataTransfer?.types.includes('Files')) ev.preventDefault();
                },
                onDrop: (ev: DragEvent) => {
                  const f = ev.dataTransfer?.files[0];
                  if (!f) return;
                  ev.preventDefault();
                  importFile(store, f);
                },
              })}
        >
          <BoardSvg store={store} />
          {/* The board's top-left corner: the running pill, then the mode banner, stacked. */}
          <div class="board-corner">
            <RunPill store={store} />
            {placing.kind !== 'select' && (
              <div class="mode-banner" role="status" data-testid="mode-banner">
                {placing.kind === 'placing'
                  ? placingText(placingDef, placing.first, { phone })
                  : placing.kind === 'selecting'
                    ? touch
                      ? 'Select: draw around parts or tap them'
                      : 'Select: drag around parts or click them'
                    : placing.kind === 'pasting'
                      ? touch
                        ? 'Paste: drag it into place'
                        : 'Paste: click where it goes'
                      : placing.from
                        ? `Wire from ${placing.from}: tap another hole`
                        : 'Wire mode: drag or tap two holes'}
                {placing.kind === 'wiring' &&
                  Object.keys(store.editor.doc.value.wires).length > 0 && (
                    <button
                      type="button"
                      class="button"
                      data-testid="tidy"
                      onClick={() => store.editor.tidy()}
                    >
                      Tidy
                    </button>
                  )}
                {placing.kind === 'pasting' && touch && (
                  <button
                    type="button"
                    class="button"
                    data-testid="paste-place"
                    onClick={() => store.editor.placePaste()}
                  >
                    Place
                  </button>
                )}
                <button
                  type="button"
                  class={placing.kind === 'pasting' ? 'button button--ghost' : 'button'}
                  data-testid="mode-done"
                  onClick={() => store.editor.cancel()}
                >
                  {placing.kind === 'placing' || placing.kind === 'pasting' ? 'Cancel' : 'Done'}
                </button>
              </div>
            )}
          </div>
          <HoleReadout store={store} at={readoutAt} />
          <div class="zoom-float">
            <ZoomControls store={store} />
          </div>
          {!phone && !card && meterOn && (
            <div ref={meterRef} class={`meter-float${meterTop ? ' meter-float--top' : ''}`}>
              <Multimeter store={store} />
            </div>
          )}
          {card && store.instrumentsCard.value && (
            <div ref={meterRef} class="meter-float instruments-float">
              <Panel
                title="Instruments"
                testId="instruments-card"
                onClose={() => (store.instrumentsCard.value = false)}
              >
                <InstrumentsSheet store={store} />
              </Panel>
            </div>
          )}
          {!phone && !card && scopeOpen && (
            <div
              ref={scopeRef}
              class="scope-float"
              data-testid="scope-float"
              style={{ bottom: `${scopeAt.bottom}px`, maxHeight: `${scopeAt.maxHeight}px` }}
            >
              <Oscilloscope store={store} />
            </div>
          )}
          <SelectionToolbar store={store} touch={touch} />
          <ContextMenu store={store} />
          <Notice store={store} />
          <Toast store={store} />
          <FailureCard store={store} phone={phone} />
          {lesson && <MistakeCard store={store} phone={phone} />}
          <PanelHost store={store} phone={phone} />
        </div>
        {phone && (
          <>
            <BottomSheet store={store} name="bin" title="Parts">
              <PartsBin store={store} />
            </BottomSheet>
            <BottomSheet store={store} name="inspector" title="Inspector">
              <Inspector store={store} />
            </BottomSheet>
            {/* Sized to the meter; the taller scope takes the half and full snaps, its half showing the
                whole screen (guidelines: Sheet, Scope card). */}
            <BottomSheet
              store={store}
              name="meter"
              title={lesson ? 'Multimeter' : 'Instruments'}
              fit={!!lesson || store.instrumentTab.value === 'meter'}
              keep={lesson ? undefined : '[data-testid="scope-screen"]'}
            >
              {lesson ? <Multimeter store={store} bare /> : <InstrumentsSheet store={store} />}
            </BottomSheet>
            {lesson && (
              <BottomSheet store={store} name="lesson" title="Lesson">
                <LessonPanel store={store} phone />
              </BottomSheet>
            )}
            <PinStrip store={store} />
          </>
        )}
      </main>
      {lesson && !phone && (
        <aside class="side side--lesson" aria-label="Lesson">
          <Panel title="Goals" class="panel--lesson">
            <LessonPanel store={store} />
          </Panel>
        </aside>
      )}
      {stacked && (
        <div
          ref={stackRef}
          class="side-stack"
          data-side={shownSide}
          style={{
            ...(shownSide === 'left'
              ? { left: `${leftX}px`, right: 'auto' }
              : { right: `${rightX}px` }),
            ...(stackMax !== null ? { maxHeight: `${stackMax}px` } : {}),
          }}
        >
          {inspecting && (
            <aside
              class={`side side--inspector${sel ? '' : ' side--group'}`}
              aria-label="Inspector"
              data-side={shownSide}
            >
              <Inspector store={store} onClose={() => store.editor.select(null)} />
            </aside>
          )}
          <PinnedCardsView store={store} />
        </div>
      )}
      <PhoneToolbar store={store} />
      <LessonIntro store={store} phone={phone} />
      <CompletionDialog store={store} phone={phone} />
      {confirmExit && (
        <ConfirmDialog
          title="Leave the lesson?"
          confirm="Leave"
          phone={phone}
          onConfirm={() => {
            setConfirmExit(false);
            lessons.exitLesson();
          }}
          onCancel={() => setConfirmExit(false)}
        >
          Your circuit isn't saved. Your stars so far are kept.
        </ConfirmDialog>
      )}
    </div>
  );
}
