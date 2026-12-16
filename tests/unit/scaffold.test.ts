import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  scripts: Record<string, string>;
};

describe('npm run check', () => {
  it('REQ-NFR-001: runs lint, format check and both type-check projects', () => {
    const check = pkg.scripts['check'] ?? '';
    expect(check).toMatch(/\beslint\b/);
    expect(check).toMatch(/prettier --check/);
    expect(check).toMatch(/tsc -p tsconfig\.json/);
    expect(check).toMatch(/tsc -p tsconfig\.pure\.json/);
  });

  it('REQ-NFR-004 / REQ-NFR-005: test, e2e and trace scripts exist', () => {
    expect(pkg.scripts['test']).toMatch(/vitest/);
    expect(pkg.scripts['e2e']).toMatch(/playwright test/);
    expect(pkg.scripts['trace']).toMatch(/scripts\/trace\.ts/);
  });
});
