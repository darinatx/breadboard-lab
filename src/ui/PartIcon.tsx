/**
 * Small bin icons, one per kind (REQ-INT-001). Unknown kinds get a generic chip. `swatch` is
 * the chosen variant's colors (bands for a resistor, one color for an LED); the icon is drawn
 * in them, so the bin needs no separate swatch (guidelines: Bin row).
 */
export function PartIcon(props: {
  kind: string;
  swatch?: readonly string[] | undefined;
  /** The chosen variant's icon text, e.g. a battery's "6V". */
  text?: string | undefined;
}) {
  const k = props.kind;
  const sw = props.swatch;
  const bands = sw && sw.length > 1 ? sw : ['#f3d21b', '#8b48c9', '#7a4a24'];
  return (
    <svg class="part-icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      {k === 'resistor' && (
        <>
          <line x1="2" y1="16" x2="30" y2="16" class="pi-leg" />
          <rect x="8" y="11" width="16" height="10" rx="4" fill="#d8c193" />
          {bands.map((c, i) => (
            <rect
              key={i}
              x={bands.length > 3 && i === bands.length - 1 ? 21 : 10 + i * 3}
              y="11"
              width="2"
              height="10"
              fill={c}
            />
          ))}
        </>
      )}
      {k === 'led' && (
        <>
          <line x1="13" y1="18" x2="13" y2="30" class="pi-leg" />
          <line x1="19" y1="18" x2="19" y2="27" class="pi-leg" />
          <path d="M9 20 V12 a7 7 0 0 1 14 0 V20 Z" fill={sw?.length === 1 ? sw[0] : '#ff3b3b'} />
        </>
      )}
      {k === 'battery' && (
        <>
          <rect x="5" y="9" width="22" height="16" rx="2" fill="#33373f" stroke="#888" />
          <rect x="9" y="5" width="4" height="4" fill="#bbb" />
          <rect x="19" y="5" width="4" height="4" fill="#bbb" />
          <text x="16" y="21" font-size="8" fill="#fff" text-anchor="middle">
            {props.text ?? '9V'}
          </text>
        </>
      )}
      {k === 'diode' && (
        <>
          <line x1="2" y1="16" x2="30" y2="16" class="pi-leg" />
          <rect x="9" y="12" width="14" height="8" rx="2" fill="#2a2a2a" />
          <rect x="19" y="12" width="2" height="8" fill="#d8d8d8" />
        </>
      )}
      {k === 'slide-switch' && (
        <>
          <rect x="4" y="11" width="24" height="10" rx="2" fill="#2b5fa8" />
          <rect x="9" y="12" width="7" height="8" rx="1" fill="#e9e9e9" />
        </>
      )}
      {k === 'pushbutton' && (
        <>
          <rect x="6" y="6" width="20" height="20" rx="3" fill="#2e2e2e" />
          <circle cx="16" cy="16" r="6" fill="#c8333b" />
        </>
      )}
      {!['resistor', 'led', 'battery', 'diode', 'slide-switch', 'pushbutton'].includes(k) && (
        <rect x="6" y="8" width="20" height="16" rx="2" fill="#555" />
      )}
    </svg>
  );
}
