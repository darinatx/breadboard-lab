import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('UI process rules', () => {
  it('REQ-UI-009: CLAUDE.md points every UI change at the guidelines and the screenshot review', () => {
    const rules = read('CLAUDE.md');
    expect(rules).toContain('specs/ui-guidelines.md');
    expect(rules).toMatch(/1280 × 800 and 375 × 812/);
  });

  it('REQ-UI-009: the design template asks which UI components a phase uses', () => {
    expect(read('specs/templates/design.md')).toContain('## UI components used');
  });

  it('REQ-UI-001: npm run check runs the UI token lint', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    expect(pkg.scripts['check']).toContain('scripts/ui-lint.ts');
  });
});
