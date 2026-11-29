/** Discriminated result helpers and exhaustiveness guard for AirWise. */

/** Validation or computation outcome discriminated union. */
export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

/** Client-side API call outcome discriminated union. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: string; status: number };

/** Construct a successful validation result. */
export function ok<T>(value: T): ValidationResult<T> {
  return { ok: true, value };
}

/** Construct a failed validation result with a plain-language message. */
export function fail<T = never>(error: string): ValidationResult<T> {
  return { ok: false, error };
}

/** Enforce compile-time exhaustiveness on discriminated union branches. */
export function assertNever(value: never): never {
  throw new Error(`Unhandled discriminated value: ${String(value)}`);
}
