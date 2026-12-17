// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

/**
 * Module-boundary rules (architecture.md §2.1, ADR-006, REQ-NFR-002).
 * Regexes are matched against the import specifier.
 */
const UI_LAYERS = {
  regex: '(^|/)(store|render|ui|interact|audio|worker)(/|$)',
  message: 'Pure modules must not import UI, store, worker or audio code (architecture.md §2.1).',
};
const PREACT = {
  regex: '^(preact|@preact/)',
  message: 'Pure modules must not import Preact (architecture.md §2.1).',
};
const PART_VISUAL = {
  regex: '(^|/)visual(\\.tsx?)?$',
  message: 'Pure modules must not import a part visual (ADR-006).',
};
const SPECIFIC_PART = {
  regex: '(^|/)parts/[^/]+/',
  message: 'Use the catalog registries instead of importing a specific part folder (ADR-006).',
};

const restrict = (/** @type {object[]} */ ...patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/', 'tests/fixtures/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}', 'dev/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['scripts/**', 'tests/**', '*.config.{ts,js}'],
    languageOptions: { globals: { ...globals.node } },
  },
  // Outside parts/ and catalog/: never import a specific part folder.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/parts/**', 'src/catalog/**'],
    rules: restrict(SPECIFIC_PART),
  },
  // Pure modules (not parts/catalog): no UI, no Preact, no visuals, no specific parts.
  {
    files: [
      'src/core/**',
      'src/board/**',
      'src/circuit/**',
      'src/sim/**',
      'src/mcu/**',
      'src/lessons/**',
      'src/save/**',
    ],
    rules: restrict(UI_LAYERS, PREACT, PART_VISUAL, SPECIFIC_PART),
  },
  // Lessons are pure and may use the simulation's types only (ADR-012).
  {
    files: ['src/lessons/**'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)sim(/|$)',
              allowTypeImports: true,
              message: 'Lessons may import simulation types only (ADR-012).',
            },
          ],
        },
      ],
    },
  },
  // Catalog registries and part def/model files: pure, but may reference part folders.
  {
    files: ['src/catalog/**', 'src/parts/*/def.ts', 'src/parts/*/model.ts'],
    rules: restrict(UI_LAYERS, PREACT, PART_VISUAL),
  },
);
