/**
 * Result type used by every pure-module entry point so user-caused problems
 * are returned as values, never thrown (architecture.md §1, principle 5).
 */
export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
