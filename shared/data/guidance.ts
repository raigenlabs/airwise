/** Plain-language, non-medical guidance templates keyed by risk tier. */

import type { RiskTier, TierGuidance } from "../types.ts";

/** Deterministic household guidance per effective risk tier. */
export const TIER_GUIDANCE: Record<RiskTier, TierGuidance> = {
  good: {
    tier: "good",
    headline: "Air is clean for normal routines.",
    outdoorAdvice: "Outdoor exercise, walking, and cycling are appropriate throughout the day.",
    indoorAdvice: "Natural cross-ventilation helps refresh indoor rooms.",
    maskAdvice: "No pollution mask needed for routine outdoor trips.",
  },
  moderate: {
    tier: "moderate",
    headline: "Air is acceptable, with mild smog buildup.",
    outdoorAdvice: "Keep strenuous outdoor workouts toward cleaner daylight hours if air feels hazy.",
    indoorAdvice: "Ventilate during the cleanest 2-hour window and use kitchen exhaust when cooking.",
    maskAdvice: "Optional N95/FFP2 for long roadside commutes if sensitive to traffic fumes.",
  },
  usg: {
    tier: "usg",
    headline: "Limit prolonged exertion outdoors, especially for sensitive household members.",
    outdoorAdvice: "Shift outdoor activity to the cleanest 2-hour window or shorten vigorous sessions.",
    indoorAdvice: "Keep windows closed outside the cleanest window and avoid indoor smoke sources.",
    maskAdvice: "Wear a snug N95/FFP2 mask on open-air commutes and busy streets.",
  },
  unhealthy: {
    tier: "unhealthy",
    headline: "Reduce outdoor exertion and protect indoor air quality.",
    outdoorAdvice: "Move vigorous exercise indoors and keep outdoor trips brief.",
    indoorAdvice: "Close windows during smog peaks and run a HEPA or DIY box-fan filter.",
    maskAdvice: "A well-fitted N95/FFP2 mask is strongly recommended for outdoor errands and commuting.",
  },
  very_unhealthy: {
    tier: "very_unhealthy",
    headline: "Avoid outdoor workouts and keep indoor air filtered.",
    outdoorAdvice: "Cancel non-essential outdoor exercise; reschedule errands to cleaner windows when possible.",
    indoorAdvice: "Seal drafts, keep windows shut, avoid frying/burning indoors, and run filtration continuously.",
    maskAdvice: "Wear a tight-fitting N95/FFP2 mask whenever stepping outside.",
  },
  hazardous: {
    tier: "hazardous",
    headline: "Severe winter smog alert: stay indoors with clean filtered air.",
    outdoorAdvice: "Avoid outdoor physical activity; work or learn from home if feasible.",
    indoorAdvice: "Keep all exterior doors and windows closed and run HEPA/DIY filtration in the main room.",
    maskAdvice: "Use a fit-checked N95/FFP2 mask for any unavoidable trip outdoors.",
  },
};
