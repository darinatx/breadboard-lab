// Types `import.meta.glob` for the no-DOM pure-module check (tsconfig.pure.json), which
// doesn't load Vite's client types. Phase 2 design §4.3.
interface ImportMeta {
  glob<T = unknown>(
    pattern: string | string[],
    options: { eager: true; import: 'default' },
  ): Record<string, T>;
}
