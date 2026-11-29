/** Deterministic plain-language template fallbacks when Gemini AI is unavailable. */

import { getAqiCategoryMeta } from "../../shared/aqi.ts";
import { EMERGENCY_REDIRECT_MESSAGE, MEDICAL_DISCLAIMER } from "../../shared/constants.ts";
import { INTERVENTION_MAP } from "../../shared/interventions.ts";
import { getTierGuidance } from "../../shared/risk.ts";
import type { AiActionContext, AiContextPayload } from "../../shared/validationAi.ts";
import { isEmergencyOrMedicalQuery } from "./prompts.ts";

/** Return deterministic template rationales keyed by action ID. */
export function buildFallbackRationales(actions: readonly AiActionContext[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const action of actions) {
    out[action.id] = INTERVENTION_MAP.get(action.id)?.rationaleTemplate ?? action.title;
  }
  return out;
}

/** Build a printable deterministic daily family and community briefing from computed context. */
export function buildFallbackBriefing(ctx: AiContextPayload): string {
  const tierMeta = getAqiCategoryMeta(ctx.tier);
  const guidance = getTierGuidance(ctx.tier);
  const windowLine = ctx.bestWindow
    ? `Prefer ${ctx.bestWindow.startTime.slice(11, 16)} to ${ctx.bestWindow.endTime.slice(11, 16)} for essential outdoor errands or brief ventilation.`
    : "No low-pollution daytime window was detected today; keep exterior windows shut.";
  const selectedTitles = ctx.actions
    .filter((a) => ctx.selectedIds.includes(a.id))
    .map((a) => a.title);
  const planLine =
    selectedTitles.length > 0
      ? `Active household priorities: ${selectedTitles.join("; ")}.`
      : `Top suggested steps: ${ctx.actions
          .slice(0, 3)
          .map((a) => a.title)
          .join("; ") || "Keep indoor air filtered and limit outdoor exertion."}`;

  return [
    `Daily AirWise Briefing for ${ctx.locationLabel} (${tierMeta.label}): ${guidance.headline}`,
    `${guidance.outdoorAdvice} ${windowLine}`,
    `${guidance.indoorAdvice} ${guidance.maskAdvice}`,
    planLine,
    MEDICAL_DISCLAIMER,
  ].join("\n\n");
}

function detectTopic(lower: string): "mask" | "commute" | "children" | "general" {
  if (lower.includes("mask")) return "mask";
  if (lower.includes("commute") || lower.includes("travel") || lower.includes("drive")) return "commute";
  if (lower.includes("kid") || lower.includes("child") || lower.includes("play") || lower.includes("outside")) {
    return "children";
  }
  return "general";
}

/** Build a deterministic template answer to common assistant questions. */
export function buildFallbackAssistantReply(ctx: AiContextPayload, message: string): string {
  if (isEmergencyOrMedicalQuery(message)) {
    return EMERGENCY_REDIRECT_MESSAGE;
  }
  const guidance = getTierGuidance(ctx.tier);
  const tierLabel = getAqiCategoryMeta(ctx.tier).label;
  const topic = detectTopic(message.toLowerCase());

  if (topic === "mask") {
    return `Under ${tierLabel} conditions in ${ctx.locationLabel}: ${guidance.maskAdvice} Note that children under 2 should not wear face coverings. ${MEDICAL_DISCLAIMER}`;
  }
  if (topic === "commute") {
    return `Under ${tierLabel} conditions in ${ctx.locationLabel}: shifting open-roadway or car trips to enclosed transit, carpooling, or remote days lowers both personal intake and neighborhood tailpipe emissions. Use the Impact Explorer checkboxes to compare commute changes live. ${MEDICAL_DISCLAIMER}`;
  }
  if (topic === "children") {
    const windowNote = ctx.bestWindow
      ? `If going outside, aim for the cleaner ${ctx.bestWindow.startTime.slice(11, 16)}-${ctx.bestWindow.endTime.slice(11, 16)} window.`
      : "";
    return `Under ${tierLabel} conditions in ${ctx.locationLabel}: ${guidance.outdoorAdvice} ${windowNote} ${MEDICAL_DISCLAIMER}`.trim();
  }
  return `For ${ctx.locationLabel} (${tierLabel}): ${guidance.headline} ${guidance.indoorAdvice} ${MEDICAL_DISCLAIMER}`;
}
