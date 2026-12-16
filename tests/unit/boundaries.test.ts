import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const eslint = new ESLint({ cwd: root });

async function boundaryErrors(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === 'no-restricted-imports')
    .map((m) => m.message);
}

describe('module boundaries (architecture.md §2.1)', () => {
  it.each([
    ['src/sim/probe.ts', "import { h } from 'preact';\nexport const x = h;\n"],
    ['src/sim/probe.ts', "import { x } from '../store/doc';\nexport const y = x;\n"],
    ['src/core/probe.ts', "import { x } from '../ui/panel';\nexport const y = x;\n"],
    ['src/mcu/vm/probe.ts', "import { x } from '../../worker/host';\nexport const y = x;\n"],
    ['src/board/probe.ts', "import { signal } from '@preact/signals';\nexport const y = signal;\n"],
    ['src/circuit/probe.ts', "import { x } from '../store/appStore';\nexport const y = x;\n"],
    ['src/lessons/probe.ts', "import { x } from '../store/appStore';\nexport const y = x;\n"],
    ['src/lessons/probe.ts', "import { h } from 'preact';\nexport const y = h;\n"],
  ])('REQ-NFR-002 / REQ-SIM-016: %s may not import UI code', async (file, code) => {
    expect(await boundaryErrors(file, code)).not.toHaveLength(0);
  });

  it('REQ-LES-004: lessons may import simulation types but not the engine (ADR-012)', async () => {
    const errors = async (code: string) => {
      const [r] = await eslint.lintText(code, { filePath: 'src/lessons/probe.ts' });
      return (r?.messages ?? []).filter((m) => m.ruleId?.endsWith('no-restricted-imports'));
    };
    expect(
      await errors(
        "import { createEngine } from '../sim/engine';\nexport const y = createEngine;\n",
      ),
    ).not.toHaveLength(0);
    expect(
      await errors(
        "import type { SimSnapshot } from '../sim/snapshot';\nexport type Y = SimSnapshot;\n",
      ),
    ).toHaveLength(0);
  });

  it('REQ-NFR-002: a part model may not import its visual', async () => {
    const code = "import V from './visual';\nexport const y = V;\n";
    expect(await boundaryErrors('src/parts/led/model.ts', code)).not.toHaveLength(0);
  });

  it('REQ-NFR-002: code outside parts/ and catalog/ may not import a specific part (ADR-006)', async () => {
    const code = "import d from '../parts/led/def';\nexport const y = d;\n";
    expect(await boundaryErrors('src/ui/probe.tsx', code)).not.toHaveLength(0);
    expect(await boundaryErrors('src/catalog/probe.ts', code)).toHaveLength(0);
  });

  it('REQ-NFR-002: UI code may import Preact', async () => {
    const code = "import { h } from 'preact';\nexport const x = h;\n";
    expect(await boundaryErrors('src/ui/probe.tsx', code)).toHaveLength(0);
  });
});
