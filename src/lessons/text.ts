/**
 * Lesson text (design §3; REQ-LES-001): paragraphs separated by blank lines, with
 * **bold**, *italic*, [ROLE] part chips and {{ROLE.value}} placeholders. Pure.
 */

export type Span =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'role'; role: string }
  | { kind: 'value'; role: string; key: string };

export type Paragraph = Span[];

const TOKEN =
  /\*\*(.+?)\*\*|\*(.+?)\*|\[([A-Z][A-Za-z]*[0-9]*)\]|\{\{([A-Z][A-Za-z]*[0-9]*)\.([A-Za-z]+)\}\}/g;

function spans(line: string): Span[] {
  const out: Span[] = [];
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    const i = m.index;
    if (i > last) out.push({ kind: 'text', text: line.slice(last, i) });
    if (m[1] !== undefined) out.push({ kind: 'bold', text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: 'italic', text: m[2] });
    else if (m[3] !== undefined) out.push({ kind: 'role', role: m[3] });
    else out.push({ kind: 'value', role: m[4]!, key: m[5]! });
    last = i + m[0].length;
  }
  if (last < line.length) out.push({ kind: 'text', text: line.slice(last) });
  return out;
}

export function parseText(t: string): Paragraph[] {
  return t
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0)
    .map(spans);
}

/** Every role a text mentions, as a chip or a value. */
export function rolesIn(t: string): string[] {
  const out = new Set<string>();
  for (const p of parseText(t))
    for (const s of p) if (s.kind === 'role' || s.kind === 'value') out.add(s.role);
  return [...out];
}

/** Plain text with roles replaced by their labels (screen readers, the phone strip). */
export function plainText(t: string, label: (role: string) => string = (r) => r): string {
  return parseText(t)
    .map((p) =>
      p
        .map((s) =>
          s.kind === 'role'
            ? label(s.role)
            : s.kind === 'value'
              ? `${label(s.role)} ${s.key}`
              : s.text,
        )
        .join(''),
    )
    .join(' ');
}
