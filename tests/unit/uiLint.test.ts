import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { lintCss } from '../../scripts/ui-lint.ts';

const props = (css: string) => lintCss(css).map((f) => `${f.line}:${f.prop}`);

describe('UI token lint', () => {
  it('REQ-UI-001: flags raw colors in any property', () => {
    expect(props('.a {\n  color: #fff;\n  background: rgb(0 0 0 / 0.4);\n}')).toEqual([
      '2:color',
      '3:background',
    ]);
  });

  it('REQ-UI-001: flags raw sizes in type, spacing and radius properties', () => {
    const css = `.a {
  font-size: 0.95rem;
  padding: 4px 6px;
  gap: 8px;
  border-radius: 10px;
  min-height: 32px;
  margin-top: -2px;
}`;
    expect(props(css)).toEqual([
      '2:font-size',
      '3:padding',
      '4:gap',
      '5:border-radius',
      '6:min-height',
      '7:margin-top',
    ]);
  });

  it('REQ-UI-001: allows tokens, zero, 1px, percentages and other properties', () => {
    const css = `.a {
  padding: var(--space-2) 0;
  margin: 0 1px;
  gap: var(--space-1);
  border-radius: 50%;
  width: 260px;
  border: 1px solid var(--line);
  background: color-mix(in srgb, var(--accent) 20%, transparent);
  font-size: var(--text-sm);
}`;
    expect(lintCss(css)).toEqual([]);
  });

  it('REQ-UI-001: skips :root, exempt regions and allowed lines', () => {
    const css = `:root {
  --bg: #1d2330;
}
@media (pointer: fine) {
  :root { --x: 3px; }
  .b { gap: 3px; }
}
/* ui-lint: exempt-start part colors */
.led { fill: #ff0000; }
/* ui-lint: exempt-end */
.c { padding: 3px; /* ui-lint: allow — optical alignment */ }
.d { color: #000; }`;
    expect(props(css)).toEqual(['6:gap', '12:color']);
  });

  it('REQ-UI-001: ignores colors inside comments and strings it can tell apart', () => {
    expect(lintCss(".a { content: '#fff'; /* was #000 */ }")).toEqual([]);
  });

  it('REQ-UI-001: the app stylesheet uses only tokens', () => {
    const css = readFileSync(new URL('../../src/ui/app.css', import.meta.url), 'utf8');
    expect(lintCss(css).map((f) => `${f.line} ${f.prop}: ${f.value}`)).toEqual([]);
  });

  it('REQ-UI-011: the scope tokens exist and are at least 3:1 on the background', () => {
    const css = readFileSync(new URL('../../src/ui/app.css', import.meta.url), 'utf8');
    const token = (name: string) => css.match(new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const bg = token('--bg');
    expect(bg).toBeDefined();
    for (const name of ['--scope-1', '--scope-2', '--scope-ground']) {
      const fg = token(name);
      expect(fg, name).toBeDefined();
      const [hi, lo] = [lum(fg!), lum(bg!)].sort((a, b) => b - a);
      expect((hi! + 0.05) / (lo! + 0.05), name).toBeGreaterThanOrEqual(3);
    }
  });
});
