import { defaultBody } from '../../circuit/placement.ts';
import { defineVisual, fmt } from '../../render/visual.ts';
import { iconText, LegEnd, PartRoot } from '../../render/visualKit.tsx';
import { amps } from '../../render/cardText.ts';

const W = 3.4;
const H = 1.9;

/** A small USB plug block with a "5V" lamp that goes out when the port turns off (design §5.7). */
export default defineVisual({
  kind: 'usb-supply',
  /** The light block: USB port, green lamp and "5V", with red and black leads (REQ-CMP-020). */
  binIcon(look) {
    return (
      <>
        <line x1="11" y1="22" x2="11" y2="31" stroke="#d33" stroke-width="2" />
        <line x1="21" y1="22" x2="21" y2="31" stroke="#222" stroke-width="2" />
        <rect x="1" y="7" width="30" height="16" rx="2" fill="#d9dbe0" stroke="#777" />
        <rect x="4" y="11.5" width="9" height="5" rx="1" fill="#2b2f36" />
        <circle cx="16.5" cy="14" r="2" fill="#3fd65a" />
        {iconText(look.text ?? '5V', { x: 24.5, y: 17.5, size: 9, fill: '#222', maxWidth: 10 })}
      </>
    );
  },
  /** On, or turned off with why (REQ-CMP-020). */
  card(reading, ctx) {
    const tripped = reading.outputs['tripped'];
    if (!ctx.running || tripped === undefined) return null;
    if (tripped !== true) return { state: { text: 'On', tone: 'on' } };
    const asked = Number(reading.outputs['wouldDraw'] ?? 0);
    const allowed = Number(reading.outputs['limit'] ?? 0);
    return {
      state: { text: 'Turned off', tone: 'danger' },
      note: {
        text: `USB port turned off: ${amps(asked)} asked for, ${amps(allowed)} allowed`,
        tone: 'danger',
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
    const off = p.reading?.outputs['tripped'] === true;
    const tPlus = { x: body.x - W / 4, y: body.y + H / 2 - 0.3 };
    const tMinus = { x: body.x + W / 4, y: body.y + H / 2 - 0.3 };
    const lead = (from: { x: number; y: number }, to: { x: number; y: number }) =>
      `M ${fmt(from.x)} ${fmt(from.y)} Q ${fmt(from.x)} ${fmt((from.y + to.y) / 2)} ${fmt(to.x)} ${fmt(to.y)}`;
    return (
      <PartRoot p={p} extra={{ 'data-tripped': String(off) }}>
        {plus && <path class="part__lead part__lead--plus" d={lead(tPlus, plus)} />}
        {minus && <path class="part__lead part__lead--minus" d={lead(tMinus, minus)} />}
        <g data-region="body">
          <rect
            class="part__body part__body--usb"
            x={fmt(body.x - W / 2)}
            y={fmt(body.y - H / 2)}
            width={W}
            height={H}
            rx={0.2}
          />
          <rect
            class="part__usb-port"
            x={fmt(body.x - W / 2 + 0.25)}
            y={fmt(body.y - 0.45)}
            width={1.2}
            height={0.55}
            rx={0.06}
          />
          <circle
            class={off ? 'part__lamp part__lamp--off' : 'part__lamp part__lamp--on'}
            data-lamp={off ? 'off' : 'on'}
            cx={fmt(body.x + 0.55)}
            cy={fmt(body.y - 0.2)}
            r={0.22}
          />
          <text
            class="part__text part__text--small"
            x={fmt(body.x + 1.2)}
            y={fmt(body.y - 0.2)}
            text-anchor="middle"
            dominant-baseline="central"
          >
            5V
          </text>
        </g>
        {plus && <LegEnd at={plus} pin="+" grab />}
        {minus && <LegEnd at={minus} pin="-" grab />}
      </PartRoot>
    );
  },
});
