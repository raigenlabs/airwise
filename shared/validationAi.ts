/** Client and server validators for AI rationale, briefing, and assistant endpoints. */

import { MAX_VALID_AQI, MIN_VALID_AQI, VALIDATION_LIMITS } from "./constants.ts";
import { fail, ok, type ValidationResult } from "./result.ts";
import { sanitizeStr } from "./sanitize.ts";
import type { ChatMessage, RiskTier, SensitivityFlag, TimeWindow } from "./types.ts";
import { isRecord, parseEnumValue, parseNumberInRange } from "./validation.ts";

const RISK_TIERS: readonly RiskTier[] = [
  "good",
  "moderate",
  "usg",
  "unhealthy",
  "very_unhealthy",
  "hazardous",
];

/** Compact action metadata passed to AI endpoints (no raw numbers invented by AI). */
export interface AiActionContext {
  id: string;
  title: string;
  group: "routine" | "indoor" | "alternatives";
}

/** Compact engine-computed air context passed to AI prompts. */
export interface AiContextPayload {
  locationLabel: string;
  currentAqi: number;
  tier: RiskTier;
  bestWindow: TimeWindow | null;
  worstWindow: TimeWindow | null;
  sensitivities: Record<SensitivityFlag, boolean>;
  actions: AiActionContext[];
  selectedIds: string[];
}

/** Request payload for POST /api/plan-explain. */
export interface PlanExplainRequest {
  context: AiContextPayload;
}

/** Request payload for POST /api/briefing-stream. */
export interface BriefingRequest {
  context: AiContextPayload;
}

/** Request payload for POST /api/assistant-stream. */
export interface AssistantRequest {
  context: AiContextPayload;
  message: string;
  history: ChatMessage[];
}

function parseWindow(raw: unknown): ValidationResult<TimeWindow | null> {
  if (raw === null || raw === undefined) {
    return ok(null);
  }
  if (!isRecord(raw)) {
    return fail("Window must be null or an object.");
  }
  const startTime = sanitizeStr(raw.startTime, 20);
  const endTime = sanitizeStr(raw.endTime, 20);
  const meanAqi = parseNumberInRange(raw.meanAqi, MIN_VALID_AQI, MAX_VALID_AQI, "Window AQI");
  if (!startTime || !endTime || !meanAqi.ok) {
    return fail("Invalid time window.");
  }
  return ok({ startTime, endTime, meanAqi: Math.round(meanAqi.value) });
}

function parseActions(raw: unknown): ValidationResult<AiActionContext[]> {
  if (!Array.isArray(raw) || raw.length > VALIDATION_LIMITS.maxSelectedIds) {
    return fail("Actions list is invalid.");
  }
  const items: AiActionContext[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) {
      return fail("Action item must be an object.");
    }
    const id = sanitizeStr(entry.id, 60);
    const title = sanitizeStr(entry.title, VALIDATION_LIMITS.maxActionTitleLength);
    const group = parseEnumValue(entry.group, ["routine", "indoor", "alternatives"], "Action group");
    if (!id || !title || !group.ok) {
      return fail("Action item is missing required fields.");
    }
    items.push({ id, title, group: group.value });
  }
  return ok(items);
}

function parseSelectedIds(raw: unknown): ValidationResult<string[]> {
  if (!Array.isArray(raw) || raw.length > VALIDATION_LIMITS.maxSelectedIds) {
    return fail("Selected action IDs must be an array.");
  }
  const ids: string[] = [];
  for (const item of raw) {
    const cleaned = sanitizeStr(item, 60);
    if (!cleaned) {
      return fail("Selected action ID must be a non-empty string.");
    }
    ids.push(cleaned);
  }
  return ok(ids);
}

function parseSensitivities(raw: unknown): ValidationResult<Record<SensitivityFlag, boolean>> {
  if (!isRecord(raw)) {
    return fail("Sensitivities must be an object.");
  }
  return ok({
    children: raw.children === true,
    olderAdults: raw.olderAdults === true,
    respiratoryOrHeart: raw.respiratoryOrHeart === true,
    pregnancy: raw.pregnancy === true,
  });
}

/** Validate the grounded air and household context passed to AI routes. */
export function validateAiContext(raw: unknown): ValidationResult<AiContextPayload> {
  if (!isRecord(raw)) {
    return fail("Context payload must be an object.");
  }
  const locationLabel = sanitizeStr(raw.locationLabel, VALIDATION_LIMITS.maxQueryLength);
  if (!locationLabel) {
    return fail("Location label is required.");
  }
  const currentAqi = parseNumberInRange(raw.currentAqi, MIN_VALID_AQI, MAX_VALID_AQI, "Current AQI");
  if (!currentAqi.ok) return currentAqi;

  const tier = parseEnumValue(raw.tier, RISK_TIERS, "Risk tier");
  if (!tier.ok) return tier;

  const bestWindow = parseWindow(raw.bestWindow);
  if (!bestWindow.ok) return bestWindow;

  const worstWindow = parseWindow(raw.worstWindow);
  if (!worstWindow.ok) return worstWindow;

  const sensitivities = parseSensitivities(raw.sensitivities);
  if (!sensitivities.ok) return sensitivities;

  const actions = parseActions(raw.actions);
  if (!actions.ok) return actions;

  const selectedIds = parseSelectedIds(raw.selectedIds);
  if (!selectedIds.ok) return selectedIds;

  return ok({
    locationLabel,
    currentAqi: Math.round(currentAqi.value),
    tier: tier.value,
    bestWindow: bestWindow.value,
    worstWindow: worstWindow.value,
    sensitivities: sensitivities.value,
    actions: actions.value,
    selectedIds: selectedIds.value,
  });
}

const ERR_OBJECT_BODY = "Request body must be an object.";

/** Validate request bodies that carry only the grounded AI context. */
export function validateContextRequest(raw: unknown): ValidationResult<PlanExplainRequest> {
  if (!isRecord(raw)) {
    return fail(ERR_OBJECT_BODY);
  }
  const context = validateAiContext(raw.context);
  if (!context.ok) return context;
  return ok({ context: context.value });
}

/** Validate POST /api/plan-explain request body. */
export const validatePlanExplainBody = validateContextRequest;

/** Validate POST /api/briefing-stream request body. */
export const validateBriefingBody: (raw: unknown) => ValidationResult<BriefingRequest> =
  validateContextRequest;

function parseHistory(raw: unknown): ValidationResult<ChatMessage[]> {
  if (raw === undefined) {
    return ok([]);
  }
  if (!Array.isArray(raw) || raw.length > VALIDATION_LIMITS.maxChatHistoryTurns) {
    return fail(`Chat history cannot exceed ${VALIDATION_LIMITS.maxChatHistoryTurns} turns.`);
  }
  const turns: ChatMessage[] = [];
  for (const item of raw) {
    if (!isRecord(item)) {
      return fail("Chat history entry must be an object.");
    }
    const role = parseEnumValue(item.role, ["user", "assistant"], "Message role");
    const text = sanitizeStr(item.text, VALIDATION_LIMITS.maxChatMessageLength);
    if (!role.ok || !text) {
      return fail("Invalid chat history entry.");
    }
    turns.push({ role: role.value, text });
  }
  return ok(turns);
}

/** Validate POST /api/assistant-stream request body. */
export function validateAssistantBody(raw: unknown): ValidationResult<AssistantRequest> {
  if (!isRecord(raw)) {
    return fail(ERR_OBJECT_BODY);
  }
  const context = validateAiContext(raw.context);
  if (!context.ok) return context;

  const message = sanitizeStr(raw.message, VALIDATION_LIMITS.maxChatMessageLength);
  if (!message) {
    return fail("Message cannot be empty.");
  }
  const history = parseHistory(raw.history);
  if (!history.ok) return history;

  return ok({
    context: context.value,
    message,
    history: history.value,
  });
}
