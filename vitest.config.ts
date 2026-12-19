import { configDefaults, defineConfig } from 'vitest/config';

/** Timing tests (REQ-SIM-013, REQ-SIM-024, REQ-FAIL-019) measure wall time, so they run alone, after the rest. */
const PERF = ['src/sim/perf.test.ts'];

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30_000,
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.ts'],
          exclude: [...configDefaults.exclude, ...PERF],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'perf',
          include: PERF,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
