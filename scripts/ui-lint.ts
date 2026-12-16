/**
 * UI token lint (REQ-UI-001, Phase 4b design §4, ADR-011).
 *
 * Fails on raw colors anywhere, and on raw lengths in spacing, type and radius properties,
 * outside the `:root` token block. Exempt regions (`/* ui-lint: exempt-start <reason> *\/` …
 * `/* ui-lint: exempt-end *\/`) hold physical colors (parts, breadboard, board effects). A
 * declaration whose line ends with `/* ui-lint: allow — <reason> *\/` is allowed.
 *
 * Run: node scripts/ui-lint.ts (part of npm run check)
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Finding {
  line: number;
  prop: string;
  value: string;
  reason: string;
}

const SIZED =
  /^(font-size|border(-(top|bottom)-(left|right))?-radius|gap|row-gap|column-gap|margin(-\w+)*|padding(-\w+)*|min-width|min-height)$/;
const COLOR = /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i;
const LENGTH = /(?<![\w-])(-?\d*\.?\d+)(px|rem|em)\b/g;

function check(prop: string, raw: string): string | null {
  const value = raw.replace(/(['"]).*?\1/g, "''");
  if (COLOR.test(value)) return 'raw color: use a color token';
  if (!SIZED.test(prop)) return null;
  for (const m of value.matchAll(LENGTH)) {
    const n = Math.abs(Number(m[1]));
    if (n === 0 || (n === 1 && m[2] === 'px')) continue;
    return 'raw size: use a space, text or radius token';
  }
  return null;
}

/** Pure core: findings for one stylesheet. */
export function lintCss(text: string): Finding[] {
  const findings: Finding[] = [];
  const allowLines = new Set<number>();
  let line = 1;
  let depth = 0;
  let rootDepth: number | null = null;
  let exempt = false;
  let buf = '';

  const declaration = () => {
    const decl = buf.trim();
    buf = '';
    if (rootDepth !== null || exempt || !decl.includes(':')) return;
    const i = decl.indexOf(':');
    const prop = decl.slice(0, i).trim().toLowerCase();
    const value = decl
      .slice(i + 1)
      .replace(/\s+/g, ' ')
      .trim();
    const reason = check(prop, value);
    if (reason) findings.push({ line, prop, value, reason });
  };

  for (let k = 0; k < text.length; k++) {
    const c = text[k]!;
    if (c === '/' && text[k + 1] === '*') {
      const end = text.indexOf('*/', k + 2);
      const body = text.slice(k + 2, end < 0 ? text.length : end);
      if (/ui-lint:\s*exempt-start/.test(body)) exempt = true;
      else if (/ui-lint:\s*exempt-end/.test(body)) exempt = false;
      else if (/ui-lint:\s*allow/.test(body)) allowLines.add(line);
      line += body.split('\n').length - 1;
      k = end < 0 ? text.length : end + 1;
      continue;
    }
    if (c === '"' || c === "'") {
      const end = text.indexOf(c, k + 1);
      buf += text.slice(k, end < 0 ? text.length : end + 1);
      k = end < 0 ? text.length : end;
      continue;
    }
    if (c === '\n') line++;
    if (c === '{') {
      if (rootDepth === null && /(^|[\s,]):root\s*$/.test(buf.trim())) rootDepth = depth;
      buf = '';
      depth++;
    } else if (c === '}') {
      declaration();
      depth--;
      if (rootDepth !== null && depth === rootDepth) rootDepth = null;
    } else if (c === ';') {
      declaration();
    } else {
      buf += c;
    }
  }
  return findings.filter((f) => !allowLines.has(f.line));
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.css') ? [p] : [];
  });
}

function main(): void {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = [...walk(join(root, 'src/ui')), ...walk(join(root, 'src/render'))];
  let count = 0;
  for (const file of files) {
    for (const f of lintCss(readFileSync(file, 'utf8'))) {
      count++;
      console.log(`${relative(root, file)}:${f.line}  ${f.prop}: ${f.value}  → ${f.reason}`);
    }
  }
  if (count) {
    console.log(`\nui-lint: ${count} raw value(s). See specs/ui-guidelines.md §2.`);
    process.exitCode = 1;
  }
}

if (import.meta.main) main();
