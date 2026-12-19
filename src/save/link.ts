/**
 * Compact share links (Phase 6 design §5.3; ADR-015; REQ-SAVE-008, 009). A version-2 save file
 * becomes a byte-oriented body (varints, numbered variants and holes, deltas, defaults left
 * out), plus a CRC-32. The store deflates it and writes base64url; this module is pure.
 * Wires are never re-routed: every bend travels, rounded to 1/16 of a hole.
 */
import { HOLE_COUNT, holeAtIndex, holeIndex, type HoleKey } from '../board/keys.ts';
import type { Catalog } from '../catalog/index.ts';
import { inputFromIndex, inputIndex } from '../catalog/inputs.ts';
import { WIRE_COLORS } from '../circuit/document.ts';
import { holePoint } from '../circuit/geometry.ts';
import { err, ok, type Result } from '../core/result.ts';
import { SAVE_FORMAT, SAVE_VERSION, type SaveFileV2 } from './format.ts';
import { checkSaveFile, NOT_CIRCUIT, type LoadError } from './migrate.ts';
import { validate } from '../core/schemaKit.ts';
import { saveFileSchema } from './format.ts';
import codeTable from './variantCodes.json' with { type: 'json' };

/** The link version, written in the fragment as `#c1.` (separate from the save version). */
export const LINK_VERSION = 1;
export const LINK_PREFIX = `c${LINK_VERSION}.`;
/** 1/16 of a hole (REQ-SAVE-009). */
const Q = 16;
const METER_MODES = ['off', 'V', 'A', 'ohm', 'continuity'] as const;

export const INCOMPLETE = 'This link is incomplete. Ask for it again.';

const CODES: readonly string[] = codeTable;
const CODE_OF = new Map(CODES.map((d, i) => [d, i]));

// ── Bytes ───────────────────────────────────────────────────────────────

class Writer {
  private buf: number[] = [];
  byte(b: number) {
    this.buf.push(b & 0xff);
  }
  uint(n: number) {
    let v = n;
    while (v >= 0x80) {
      this.buf.push((v % 0x80) | 0x80);
      v = Math.floor(v / 0x80);
    }
    this.buf.push(v);
  }
  int(n: number) {
    this.uint(n >= 0 ? n * 2 : -n * 2 - 1);
  }
  text(s: string) {
    const b = utf8Encode(s);
    this.uint(b.length);
    for (const x of b) this.buf.push(x);
  }
  bytes(): Uint8Array {
    return Uint8Array.from(this.buf);
  }
}

class Truncated extends Error {}

class Reader {
  private i = 0;
  private readonly b: Uint8Array;
  constructor(b: Uint8Array) {
    this.b = b;
  }
  byte(): number {
    const v = this.b[this.i++];
    if (v === undefined) throw new Truncated();
    return v;
  }
  uint(): number {
    let n = 0;
    let scale = 1;
    for (let k = 0; k < 8; k++) {
      const b = this.byte();
      n += (b & 0x7f) * scale;
      if (b < 0x80) return n;
      scale *= 0x80;
    }
    throw new Truncated();
  }
  int(): number {
    const u = this.uint();
    return u % 2 === 0 ? u / 2 : -(u + 1) / 2;
  }
  text(): string {
    const n = this.uint();
    if (n > 4096) throw new Truncated();
    const out: number[] = [];
    for (let k = 0; k < n; k++) out.push(this.byte());
    return utf8Decode(out);
  }
  done(): boolean {
    return this.i === this.b.length;
  }
}

function utf8Encode(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function utf8Decode(b: number[]): string {
  let s = '';
  for (let i = 0; i < b.length;) {
    const x = b[i++] ?? 0;
    const more = x >= 0xf0 ? 3 : x >= 0xe0 ? 2 : x >= 0xc0 ? 1 : 0;
    let c = more === 3 ? x & 7 : more === 2 ? x & 15 : more === 1 ? x & 31 : x;
    for (let k = 0; k < more; k++) c = (c << 6) | ((b[i++] ?? 0) & 63);
    s += String.fromCodePoint(Math.min(c, 0x10ffff));
  }
  return s;
}

const CRC_TABLE = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = (CRC_TABLE[(c ^ x) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function toBase64Url(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = ((b[i] ?? 0) << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    const chars = i + 2 < b.length ? 4 : i + 1 < b.length ? 3 : 2;
    for (let k = 0; k < chars; k++) s += B64[(n >> (18 - 6 * k)) & 63];
  }
  return s;
}

export function fromBase64Url(s: string): Uint8Array | null {
  if (s.length % 4 === 1) return null;
  const out: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    let n = 0;
    const chunk = s.slice(i, i + 4);
    for (let k = 0; k < 4; k++) {
      const ch = chunk[k];
      const v = ch === undefined ? 0 : B64.indexOf(ch);
      if (v < 0) return null;
      n = (n << 6) | v;
    }
    out.push((n >> 16) & 255);
    if (chunk.length > 2) out.push((n >> 8) & 255);
    if (chunk.length > 3) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

// ── Circuit ⇄ body ──────────────────────────────────────────────────────

const holeNo = (board: number, hole: HoleKey): number =>
  (board - 1) * HOLE_COUNT + (holeIndex(hole) ?? 0);
const holeOf = (n: number): { board: number; hole: HoleKey } | null => {
  const board = Math.floor(n / HOLE_COUNT) + 1;
  const hole = holeAtIndex(n % HOLE_COUNT);
  return hole === null || n < 0 ? null : { board, hole };
};
const q = (v: number) => Math.round(v * Q);
const LABEL = /^(.*?)(\d+)$/;

/** Lowest free number per prefix, as `nextLabel` gives while the circuit is rebuilt in order. */
class Labels {
  private used = new Map<string, Set<number>>();
  next(prefix: string): number {
    const set = this.used.get(prefix) ?? new Set();
    let n = 1;
    while (set.has(n)) n++;
    return n;
  }
  take(label: string) {
    const m = LABEL.exec(label);
    if (!m) return;
    const prefix = m[1] ?? '';
    const set = this.used.get(prefix) ?? new Set<number>();
    set.add(Number(m[2]));
    this.used.set(prefix, set);
  }
}

export type LinkError = { code: 'unknown-part'; defId: string };

/**
 * The link body for a save file: bytes, CRC-32 last (REQ-SAVE-008). Fails only for a variant
 * with no link code (run `npm run variant-codes`).
 */
export function encodeLink(f: SaveFileV2, catalog: Catalog): Result<Uint8Array, LinkError> {
  const w = new Writer();
  w.text(f.name);
  w.uint(f.boards.length);
  for (const b of f.boards) w.byte(b.splitRails ? 1 : 0);
  w.uint(f.parts.length);
  const labels = new Labels();
  for (const p of f.parts) {
    const code = CODE_OF.get(p.defId);
    const e = catalog.variant(p.defId);
    if (code === undefined || !e.ok) return err({ code: 'unknown-part', defId: p.defId });
    const def = e.value.def;
    const prefix = def.labelPrefix;
    const m = LABEL.exec(p.label);
    const auto =
      m && m[1] === prefix && Number(m[2]) === labels.next(prefix) && m[2] === String(Number(m[2]));
    const numbered = m && m[1] === prefix && m[2] === String(Number(m[2]));
    const labelKind = auto ? 0 : numbered ? 1 : 2;
    labels.take(p.label);
    const inputs = f.inputs[p.id];
    const flags =
      (p.rotation / 90) |
      (p.bodySide !== undefined ? 4 : 0) |
      (p.bodySide === -1 ? 8 : 0) |
      (p.body ? 16 : 0) |
      (labelKind << 5) |
      (inputs ? 128 : 0);
    w.uint(code);
    w.byte(flags);
    const pins = def.pins.map((x) => p.pins[x.id] ?? null);
    const first = pins[0] ?? null;
    const ref = first ? holeNo(first.board, first.hole) : 0;
    pins.forEach((pos, k) => {
      if (pos === null) w.uint(0);
      else if (k === 0) w.uint(ref + 1);
      else {
        const d = holeNo(pos.board, pos.hole) - ref;
        w.uint((d >= 0 ? d * 2 : -d * 2 - 1) + 1);
      }
    });
    if (labelKind === 1) w.uint(Number(m?.[2]));
    if (labelKind === 2) w.text(p.label);
    if (p.body) {
      const o = (first && holePoint(first.hole)) || { x: 0, y: 0 };
      w.int(q(p.body.x) - q(o.x));
      w.int(q(p.body.y) - q(o.y));
    }
    if (inputs) {
      const defs = def.inputs ?? [];
      let mask = 0;
      defs.forEach((d, k) => {
        if (inputs[d.key] !== undefined) mask |= 1 << k;
      });
      w.uint(mask);
      for (const d of defs) {
        const v = inputs[d.key];
        if (v === undefined) continue;
        w.uint(
          d.type === 'boolean'
            ? v
              ? 1
              : 0
            : d.type === 'enum'
              ? Math.max(0, d.values.indexOf(v as string))
              : inputIndex(d, Number(v)),
        );
      }
    }
  }
  w.uint(f.wires.length);
  for (const x of f.wires) {
    const from = holeNo(x.from.board, x.from.hole);
    w.uint(from);
    w.int(holeNo(x.to.board, x.to.hole) - from);
    const n = x.bends.length;
    const routed = x.routed === undefined ? 0 : x.routed ? 2 : 1;
    w.byte(WIRE_COLORS.indexOf(x.color) | (routed << 3) | (Math.min(n, 7) << 5));
    if (n >= 7) w.uint(n - 7);
    const o = holePoint(x.from.hole) ?? { x: 0, y: 0 };
    let px = q(o.x);
    let py = q(o.y);
    for (const b of x.bends) {
      w.int(q(b.x) - px);
      w.int(q(b.y) - py);
      px = q(b.x);
      py = q(b.y);
    }
  }
  w.byte(METER_MODES.indexOf(f.meter.mode));
  for (const probe of [f.meter.red, f.meter.black])
    w.uint(probe ? holeNo(probe.board, probe.hole) + 1 : 0);
  const body = w.bytes();
  const crc = crc32(body);
  const out = new Uint8Array(body.length + 4);
  out.set(body);
  out.set([crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255], body.length);
  return ok(out);
}

/**
 * A link body back to a save file, checked like any file (REQ-SAVE-007, 008). Ids are `p1…`,
 * `w1…` in order. Never throws.
 */
export function decodeLink(bytes: Uint8Array, catalog: Catalog): Result<SaveFileV2, LoadError> {
  if (bytes.length < 5) return err({ code: 'incomplete', message: INCOMPLETE });
  const body = bytes.subarray(0, bytes.length - 4);
  const t = bytes.subarray(bytes.length - 4);
  const crc = (((t[0] ?? 0) << 24) | ((t[1] ?? 0) << 16) | ((t[2] ?? 0) << 8) | (t[3] ?? 0)) >>> 0;
  if (crc32(body) !== crc) return err({ code: 'incomplete', message: INCOMPLETE });
  let file: SaveFileV2;
  try {
    file = readBody(new Reader(body), catalog);
  } catch (e) {
    if (e instanceof UnknownCode)
      return err({ code: 'unknown-part', message: "It uses a part this version doesn't have." });
    return err({ code: 'not-circuit', message: NOT_CIRCUIT });
  }
  const v = validate(saveFileSchema, file);
  if (!v.ok) return err({ code: 'not-circuit', message: NOT_CIRCUIT });
  return checkSaveFile(v.value, catalog);
}

class UnknownCode extends Error {}

function readBody(r: Reader, catalog: Catalog): SaveFileV2 {
  const name = r.text();
  const boardCount = r.uint();
  if (boardCount < 1 || boardCount > 16) throw new Truncated();
  const boards = Array.from({ length: boardCount }, (_, i) => ({
    n: i + 1,
    splitRails: (r.byte() & 1) === 1,
  }));
  const partCount = r.uint();
  if (partCount > 2000) throw new Truncated();
  const labels = new Labels();
  const parts: SaveFileV2['parts'] = [];
  const inputs: SaveFileV2['inputs'] = {};
  const posOf = (n: number) => {
    const h = holeOf(n);
    if (!h) throw new Truncated();
    return h;
  };
  for (let i = 0; i < partCount; i++) {
    const defId = CODES[r.uint()];
    const e = defId === undefined ? null : catalog.variant(defId);
    if (!e || !e.ok) throw new UnknownCode();
    const def = e.value.def;
    const flags = r.byte();
    const id = `p${i + 1}`;
    const pins: SaveFileV2['parts'][number]['pins'] = {};
    let ref: number | null = null;
    def.pins.forEach((pin, k) => {
      const v = r.uint();
      if (v === 0) pins[pin.id] = null;
      else if (k === 0) {
        ref = v - 1;
        pins[pin.id] = posOf(ref);
      } else {
        const z = v - 1;
        pins[pin.id] = posOf((ref ?? 0) + (z % 2 === 0 ? z / 2 : -(z + 1) / 2));
      }
    });
    const labelKind = (flags >> 5) & 3;
    const label =
      labelKind === 0
        ? `${def.labelPrefix}${labels.next(def.labelPrefix)}`
        : labelKind === 1
          ? `${def.labelPrefix}${r.uint()}`
          : r.text();
    labels.take(label);
    const part: SaveFileV2['parts'][number] = {
      id,
      defId: defId as string,
      label,
      rotation: ((flags & 3) * 90) as 0 | 90 | 180 | 270,
      pins,
    };
    if (flags & 16) {
      const first = pins[def.pins[0]?.id ?? ''] ?? null;
      const o = (first && holePoint(first.hole)) || { x: 0, y: 0 };
      const board = first?.board ?? 1;
      part.body = { board, x: (q(o.x) + r.int()) / Q, y: (q(o.y) + r.int()) / Q };
    }
    if (flags & 4) part.bodySide = flags & 8 ? -1 : 1;
    if (flags & 128) {
      const mask = r.uint();
      const values: Record<string, boolean | string | number> = {};
      (def.inputs ?? []).forEach((d, k) => {
        if (!(mask & (1 << k))) return;
        const v = r.uint();
        if (d.type === 'boolean') values[d.key] = v === 1;
        else if (d.type === 'number') values[d.key] = inputFromIndex(d, v);
        else {
          const s = d.values[v];
          if (s === undefined) throw new Truncated();
          values[d.key] = s;
        }
      });
      inputs[id] = values;
    }
    parts.push(part);
  }
  const wireCount = r.uint();
  if (wireCount > 4000) throw new Truncated();
  const wires: SaveFileV2['wires'] = [];
  for (let i = 0; i < wireCount; i++) {
    const fromN = r.uint();
    const from = posOf(fromN);
    const to = posOf(fromN + r.int());
    const b = r.byte();
    const color = WIRE_COLORS[b & 7];
    if (!color) throw new Truncated();
    const routedBits = (b >> 3) & 3;
    let n = b >> 5;
    if (n === 7) n += r.uint();
    if (n > 64) throw new Truncated();
    const o = holePoint(from.hole) ?? { x: 0, y: 0 };
    let px = q(o.x);
    let py = q(o.y);
    const bends: SaveFileV2['wires'][number]['bends'] = [];
    for (let k = 0; k < n; k++) {
      px += r.int();
      py += r.int();
      bends.push({ board: from.board, x: px / Q, y: py / Q });
    }
    const wire: SaveFileV2['wires'][number] = { id: `w${i + 1}`, from, to, color, bends };
    if (routedBits) wire.routed = routedBits === 2;
    wires.push(wire);
  }
  const mode = METER_MODES[r.byte()];
  if (!mode) throw new Truncated();
  const probe = () => {
    const v = r.uint();
    return v === 0 ? null : posOf(v - 1);
  };
  const red = probe();
  const black = probe();
  if (!r.done()) throw new Truncated();
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    name,
    savedAt: '',
    boards,
    parts,
    wires,
    inputs,
    meter: { mode, red, black },
  };
}
