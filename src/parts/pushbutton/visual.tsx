import { defineVisual, fmt } from '../../render/visual.ts';
import { LegEnd, PartRoot } from '../../render/visualKit.tsx';

export default defineVisual({
  kind: 'pushbutton',
  Body(p) {
    const pts = ['1a', '1b', '2a', '2b'].map((k) => p.pins[k]).filter((x) => x !== undefined);
    if (pts.length < 4) return <g />;
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const w = Math.max(...xs) - Math.min(...xs) + 0.9;
    const h = Math.max(...ys) - Math.min(...ys) + 0.9;
    const pressed = p.inputs['pressed'] === true;
    return (
      <PartRoot p={p} extra={{ 'data-pressed': String(pressed) }}>
        <rect
          data-region="body"
          class="part__body part__body--button"
          x={fmt(cx - w / 2)}
          y={fmt(cy - h / 2)}
          width={fmt(w)}
          height={fmt(h)}
          rx={0.3}
        />
        {/* Cap: hold to press (REQ-INS-004). */}
        <circle
          data-region="actuator"
          class={`part__actuator part__cap${pressed ? ' part__cap--pressed' : ''}`}
          cx={fmt(cx)}
          cy={fmt(cy)}
          r={pressed ? 0.85 : 1}
        />
        {Object.entries(p.pins).map(([k, q]) => (
          <LegEnd key={k} at={q} pin={k} />
        ))}
      </PartRoot>
    );
  },
});
