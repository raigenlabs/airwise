/** Input string sanitization and numeric clamping helpers. */

const MULTI_SPACE_REGEX = /\s+/g;

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      out += " ";
    } else {
      out += input[i] ?? "";
    }
  }
  return out;
}

/** Strip control characters, collapse whitespace, trim, and cap string length. */
export function sanitizeStr(raw: unknown, maxLength: number): string {
  if (typeof raw !== "string") {
    return "";
  }
  const cleaned = stripControlChars(raw).replace(MULTI_SPACE_REGEX, " ").trim();
  return cleaned.slice(0, Math.max(0, maxLength));
}

/** Clamp a finite number to [min, max], returning fallback for non-finite inputs. */
export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  if (num < min) {
    return min;
  }
  if (num > max) {
    return max;
  }
  return num;
}

/** Round a coordinate to 2 decimal places for coarse privacy-preserving lookups. */
export function roundCoarseCoord(coord: number): number {
  return Math.round(coord * 100) / 100;
}
