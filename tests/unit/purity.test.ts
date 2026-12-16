import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');

/** Type-checks one fixture with the pure-module compiler settings. */
function checkPure(fixture: string): { status: number | null; output: string } {
  const dir = mkdtempSync(join(tmpdir(), 'bbl-purity-'));
  const config = join(dir, 'tsconfig.json');
  writeFileSync(
    config,
    JSON.stringify({
      extends: join(root, 'tsconfig.pure.json'),
      include: [],
      files: [join(root, 'tests', 'fixtures', 'purity', fixture)],
    }),
  );
  const run = spawnSync(process.execPath, [tsc, '-p', config, '--noEmit'], { encoding: 'utf8' });
  return { status: run.status, output: run.stdout + run.stderr };
}

describe('pure modules have no browser APIs (tsconfig.pure.json)', () => {
  it('REQ-NFR-003: using document fails type-checking', () => {
    const { status, output } = checkPure('uses-dom.ts');
    expect(status).not.toBe(0);
    expect(output).toContain("Cannot find name 'document'");
  });

  it('REQ-NFR-003: plain ES code passes type-checking', () => {
    const { status, output } = checkPure('pure-ok.ts');
    expect(output).toBe('');
    expect(status).toBe(0);
  });
});
