/**
 * Traceability report (REQ-NFR-005, architecture.md §9).
 *
 * Lists every requirement in specs/phase-* /requirements.md with the test files that
 * reference it, plus test titles that carry no REQ ID. Exits 1 if a Must requirement
 * has no test or a test title has no REQ ID.
 *
 * Run: npm run trace
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Priority = 'Must' | 'Should' | 'Could' | 'Unknown';
export interface Requirement {
  id: string;
  priority: Priority;
}
export interface SourceFile {
  file: string;
  text: string;
  /** A phase not yet started (no tasks.md beside it): its requirements can't have tests yet. */
  planned?: boolean;
}
export interface ReportRow extends Requirement {
  spec: string;
  tests: string[];
  planned: boolean;
}
export interface Report {
  rows: ReportRow[];
  uncoveredMusts: string[];
  /** Untested Musts of phases not yet started; listed, but they don't fail the trace. */
  plannedMusts: string[];
  untaggedTests: { file: string; title: string }[];
  ok: boolean;
}

const REQ_ID = /REQ-[A-Z0-9]+-\d{3}/g;
const HAS_REQ_ID = /REQ-[A-Z0-9]+-\d{3}/;

export function parseRequirements(markdown: string): Requirement[] {
  const out: Requirement[] = [];
  const sections = markdown.split(/^### /m).slice(1);
  for (const section of sections) {
    const id = /^(REQ-[A-Z0-9]+-\d{3})\b/.exec(section)?.[1];
    if (!id) continue;
    const p = /\*\*Priority:\*\*\s*(Must|Should|Could)/.exec(section)?.[1];
    out.push({ id, priority: (p as Priority | undefined) ?? 'Unknown' });
  }
  return out;
}

export function findReqRefs(source: string): Set<string> {
  return new Set(source.match(REQ_ID) ?? []);
}

/** Skips a balanced (...) group starting at `start` (which must be '('). Returns index after it. */
function skipParens(src: string, start: number): number {
  let depth = 0;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return src.length;
}

/** Titles of it()/test() calls, including it.each(...)('title') and .only/.skip variants. */
export function findTestTitles(source: string): string[] {
  const titles: string[] = [];
  const call = /\b(?:it|test)(\.(?:each|only|skip|todo|concurrent|fails))?\s*\(/g;
  let m: RegExpExecArray | null;
  while ((m = call.exec(source))) {
    let i = m.index + m[0].length - 1; // at '('
    if (m[1] === '.each') {
      i = skipParens(source, i);
      while (/\s/.test(source[i] ?? '')) i++;
      if (source[i] !== '(') continue;
    }
    i++;
    while (/\s/.test(source[i] ?? '')) i++;
    const quote = source[i];
    if (quote !== "'" && quote !== '"' && quote !== '`') continue;
    let j = i + 1;
    while (j < source.length && source[j] !== quote) j += source[j] === '\\' ? 2 : 1;
    titles.push(source.slice(i + 1, j));
    call.lastIndex = j;
  }
  return titles;
}

export function buildReport(specs: SourceFile[], tests: SourceFile[]): Report {
  const refs = tests.map((t) => ({ file: t.file, ids: findReqRefs(t.text) }));
  const rows: ReportRow[] = specs.flatMap((s) =>
    parseRequirements(s.text).map((r) => ({
      ...r,
      spec: s.file,
      planned: !!s.planned,
      tests: refs.filter((t) => t.ids.has(r.id)).map((t) => t.file),
    })),
  );
  const untestedMust = (r: ReportRow) => r.priority === 'Must' && r.tests.length === 0;
  const uncoveredMusts = rows.filter((r) => untestedMust(r) && !r.planned).map((r) => r.id);
  const plannedMusts = rows.filter((r) => untestedMust(r) && r.planned).map((r) => r.id);
  const untaggedTests = tests.flatMap((t) =>
    findTestTitles(t.text)
      .filter((title) => !HAS_REQ_ID.test(title))
      .map((title) => ({ file: t.file, title })),
  );
  return {
    rows,
    uncoveredMusts,
    plannedMusts,
    untaggedTests,
    ok: uncoveredMusts.length === 0 && untaggedTests.length === 0,
  };
}

function walk(dir: string, keep: (path: string) => boolean): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir, { recursive: true }) as string[];
  } catch {
    return [];
  }
  return entries.map((e) => join(dir, e)).filter(keep);
}

function main(): void {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const read = (path: string): SourceFile => ({
    file: relative(root, path),
    text: readFileSync(path, 'utf8'),
  });

  const specs = walk(join(root, 'specs'), (p) => /phase-[^/]+\/requirements\.md$/.test(p))
    .sort()
    .map((p) => ({ ...read(p), planned: !existsSync(join(dirname(p), 'tasks.md')) }));
  const isTest = (p: string) => /\.(test|spec)\.tsx?$/.test(p) && !p.includes('/fixtures/');
  const tests = [...walk(join(root, 'src'), isTest), ...walk(join(root, 'tests'), isTest)]
    .sort()
    .map(read);

  const report = buildReport(specs, tests);
  const width = Math.max(10, ...report.rows.map((r) => r.id.length));
  console.log(`${'REQ ID'.padEnd(width)}  ${'Priority'.padEnd(8)}  Status    Tests`);
  for (const r of report.rows) {
    const status = r.tests.length
      ? 'covered'
      : r.planned
        ? 'planned'
        : r.priority === 'Must'
          ? 'MISSING'
          : 'untested';
    console.log(
      `${r.id.padEnd(width)}  ${r.priority.padEnd(8)}  ${status.padEnd(8)}  ${r.tests.join(', ')}`,
    );
  }
  console.log(`\n${report.rows.length} requirements, ${tests.length} test files.`);
  if (report.uncoveredMusts.length)
    console.log(`Must requirements with no test: ${report.uncoveredMusts.join(', ')}`);
  if (report.plannedMusts.length)
    console.log(`Planned (phase not started, no tasks.md yet): ${report.plannedMusts.join(', ')}`);
  for (const t of report.untaggedTests)
    console.log(`Test title without a REQ ID: ${t.file} › "${t.title}"`);
  if (!report.ok) process.exitCode = 1;
}

if (import.meta.main) main();
