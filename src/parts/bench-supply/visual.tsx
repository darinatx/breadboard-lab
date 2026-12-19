import { defaultBody } from '../../circuit/placement.ts';
import { defineVisual, fmt } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { short } from '../../render/cardText.ts';
import { settingsOf } from './model.ts';

const W = 6;
const H = 3.6;

/** Readout text: volts to 2 decimals, amps to 3 (REQ-CMP-019). */
export const readouts = (vt: number, i: number): { v: string; a: string } => ({
  v: Math.max(0, vt).toFixed(2),
  a: Math.max(0, i).toFixed(3),
});

/** A box with V and A readouts and a CV/CC lamp, on red and black leads (design §5.7). */
export default defineVisual({
  kind: 'bench-supply',
  /** The grey case: green readout of its range, CV lamp, red and black posts (REQ-CMP-019). */
  binIcon(look) {
    return (
      <>
        <rect x="1" y="3" width="30" height="26" rx="2" fill="#3a3f47" />
        <rect x="3.5" y="6" width="19" height="10" rx="1" fill="#101410" />
        {iconText(look.text ?? '15V', { x: 13, y: 14.5, size: 9, fill: '#7dff8a', maxWidth: 17 })}
        <circle cx="26.5" cy="11" r="2.5" fill="#3fd65a" />
        <circle cx="10" cy="23" r="3" fill="#d33" />
        <circle cx="22" cy="23" r="3" fill="#222" stroke="#888" />
      </>
    );
  },
  /** CV or CC beside the value, and why the voltage fell in CC (REQ-CMP-019). */
  card(reading, ctx) {
    if (!ctx.running || reading.outputs['cc'] === undefined) return null;
    if (reading.outputs['cc'] !== true) return { state: { text: 'CV', tone: 'on' } };
    const { limit } = settingsOf(ctx.inputs);
    const v = Number(reading.outputs['terminalVoltage'] ?? 0);
    return {
      state: { text: 'CC', tone: 'warn' },
      note: {
        text: `Current limit: it holds ${short(limit, 'A')}, so the output falls to ${short(v, 'V')}.`,
        tone: 'warn',
      },
    };
  },
  bodyRects(pins, part) {
    const body = part.body ?? defaultBody(pins);
    return [{ x: fmt(body.x - W / 2), y: fmt(body.y - H / 2), w: W, h: H }];
  },
  Body(p) {
    const plus = p.pins['+'];
    const minus = p.pins['-'];
    const body = p.body ?? p.part.body ?? defaultBody(p.pins);
    const out = p.reading?.outputs ?? {};
    const cc = out['cc'] === true;
    // Not running: the display shows the setting and no current.
    const vt =
      typeof out['terminalVoltage'] === 'number' ? out['terminalVoltage'] : settingsOf(p.inputs).v;
    const i = typeof out['outputCurrent'] === 'number' ? out['outputCurrent'] : 0;
    const shown = readouts(vt, i);
    const top = body.y - H / 2;
    const left = body.x - W / 2;
    const tPlus = { x: body.x - 1.2, y: body.y + H / 2 - 0.5 };
    const tMinus = { x: body.x + 1.2, y: body.y + H / 2 - 0.5 };
    const lead = (from: { x: number; y: number }, to: { x: number; y: number }) =>
      `M ${fmt(from.x)} ${fmt(from.y)} Q ${fmt(from.x)} ${fmt((from.y + to.y) / 2)} ${fmt(to.x)} ${fmt(to.y)}`;
    const readout = (y: number, value: string, unit: string, key: string) => (
      <g>
        <rect class="part__readout" x={fmt(left + 0.4)} y={fmt(y)} width={4} height={1} rx={0.1} />
        <text
          class="part__readout-text"
          data-readout={key}
          data-value={value}
          x={fmt(left + 3.6)}
          y={fmt(y + 0.5)}
          text-anchor="end"
          dominant-baseline="central"
        >
          {value}
        </text>
        <text
          class="part__text part__text--small"
          x={fmt(left + 4.85)}
          y={fmt(y + 0.5)}
          text-anchor="middle"
          dominant-baseline="central"
        >
          {unit}
        </text>
      </g>
    );
    return (
      <PartRoot p={p} extra={{ 'data-mode': cc ? 'cc' : 'cv' }}>
        {plus && <path class="part__lead part__lead--plus" d={lead(tPlus, plus)} />}
        {minus && <path class="part__lead part__lead--minus" d={lead(tMinus, minus)} />}
        <g data-region="body">
          <rect
            class="part__body part__body--supply"
            x={fmt(left)}
            y={fmt(top)}
            width={W}
            height={H}
            rx={0.25}
          />
          {readout(top + 0.3, shown.v, 'V', 'v')}
          {readout(top + 1.45, shown.a, 'A', 'a')}
          <circle
            class={cc ? 'part__lamp part__lamp--cc' : 'part__lamp part__lamp--cv'}
            data-lamp={cc ? 'cc' : 'cv'}
            cx={fmt(left + 5.4)}
            cy={fmt(top + 0.8)}
            r={0.28}
          />
          <text
            class="part__text part__text--small"
            x={fmt(left + 5.4)}
            y={fmt(top + 1.5)}
            text-anchor="middle"
          >
            {cc ? 'CC' : 'CV'}
          </text>
          <circle class="part__post part__post--plus" cx={fmt(tPlus.x)} cy={fmt(tPlus.y)} r={0.3} />
          <circle
            class="part__post part__post--minus"
            cx={fmt(tMinus.x)}
            cy={fmt(tMinus.y)}
            r={0.3}
          />
        </g>
        {plus && <LegEnd at={plus} pin="+" grab />}
        {minus && <LegEnd at={minus} pin="-" grab />}
      </PartRoot>
    );
  },
});
