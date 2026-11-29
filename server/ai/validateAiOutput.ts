/** Output validation and sanitization for AI rationales and streamed text. */

import { VALIDATION_LIMITS } from "../../shared/constants.ts";
import { INTERVENTION_MAP } from "../../shared/interventions.ts";
import { sanitizeStr } from "../../shared/sanitize.ts";
import type { AiActionContext } from "../../shared/validationAi.ts";

const FORBIDDEN_METRIC_REGEX = /\d+(?:\.\d+)?\s*(?:%|µg|ug|x|×)/i;
const HTML_TAG_REGEX = /<[^>]*>/g;

/** Return true if AI text includes numbers followed by %, ug/ug, x, or multiplication signs. */
export function containsForbiddenMetric(text: string): boolean {
  return FORBIDDEN_METRIC_REGEX.test(text);
}

/** Strip HTML tags and control characters from AI text so output stays plain text. */
export function sanitizeAiText(raw: string, maxLength = 2000): string {
  const noTags = raw.replace(HTML_TAG_REGEX, " ");
  return sanitizeStr(noTags, maxLength);
}

function addArrayEntry(map: Map<string, string>, item: unknown): void {
  if (typeof item !== "object" || item === null || Array.isArray(item)) {
    return;
  }
  const rec = item as Record<string, unknown>;
  if (typeof rec.id === "string" && typeof rec.rationale === "string") {
    map.set(rec.id, rec.rationale);
  }
}

function extractCandidateEntries(raw: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      addArrayEntry(map, item);
    }
    return map;
  }
  if (typeof raw === "object" && raw !== null) {
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") {
        map.set(k, v);
      }
    }
  }
  return map;
}

/** Validate AI-generated action rationales, keeping only known IDs and replacing unsafe/numeric items. */
export function validatePlanRationales(
  raw: unknown,
  actions: readonly AiActionContext[],
): Record<string, string> {
  const candidates = extractCandidateEntries(raw);
  const result: Record<string, string> = {};

  for (const action of actions) {
    const fallback = INTERVENTION_MAP.get(action.id)?.rationaleTemplate ?? action.title;
    const candidate = candidates.get(action.id);
    if (!candidate) {
      result[action.id] = fallback;
      continue;
    }
    const cleaned = sanitizeAiText(candidate, VALIDATION_LIMITS.maxRationaleLength);
    if (!cleaned || containsForbiddenMetric(cleaned)) {
      result[action.id] = fallback;
      continue;
    }
    result[action.id] = cleaned;
  }

  return result;
}
