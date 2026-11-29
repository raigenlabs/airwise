import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertNever, fail, ok } from "@shared/result.ts";
import { clampNumber, roundCoarseCoord, sanitizeStr } from "@shared/sanitize.ts";
import {
  validateCoordinates,
  validateGeocodeQuery,
  validateHouseholdProfile,
  validateManualAqi,
} from "@shared/validation.ts";
import {
  validateAssistantBody,
  validateBriefingBody,
  validatePlanExplainBody,
} from "@shared/validationAi.ts";
import { makeProfile } from "../helpers/factories.ts";

describe("result helpers", () => {
  it("constructs ok and fail values and throws on assertNever", () => {
    assert.deepEqual(ok(42), { ok: true, value: 42 });
    assert.deepEqual(fail("bad"), { ok: false, error: "bad" });
    assert.throws(() => assertNever("unexpected" as never), /Unhandled discriminated value/);
  });
});

describe("sanitize helpers", () => {
  it("strips control characters, collapses whitespace, and caps length", () => {
    assert.equal(sanitizeStr("  New\n\tDelhi\u0007  ", 20), "New Delhi");
    assert.equal(sanitizeStr("abcdef", 3), "abc");
    assert.equal(sanitizeStr(123, 10), "");
    assert.equal(sanitizeStr("abc", 0), "");
  });

  it("clamps finite numbers and falls back on invalid values", () => {
    assert.equal(clampNumber(15, 0, 10, 5), 10);
    assert.equal(clampNumber(-3, 0, 10, 5), 0);
    assert.equal(clampNumber("7", 0, 10, 5), 7);
    assert.equal(clampNumber(Number.NaN, 0, 10, 5), 5);
    assert.equal(clampNumber(Number.POSITIVE_INFINITY, 0, 10, 5), 5);
  });

  it("rounds coordinates to 2 decimal places", () => {
    assert.equal(roundCoarseCoord(28.65195), 28.65);
    assert.equal(roundCoarseCoord(-74.91599), -74.92);
  });
});

describe("core validators", () => {
  it("validates geocode queries", () => {
    assert.deepEqual(validateGeocodeQuery("  Delhi  "), { ok: true, value: "Delhi" });
    assert.equal(validateGeocodeQuery("a").ok, false);
    assert.equal(validateGeocodeQuery(null).ok, false);
  });

  it("validates coordinates including boundaries and rejects invalid values", () => {
    assert.deepEqual(validateCoordinates("28.654", "77.231"), {
      ok: true,
      value: { lat: 28.65, lon: 77.23 },
    });
    assert.deepEqual(validateCoordinates(-90, 180), {
      ok: true,
      value: { lat: -90, lon: 180 },
    });
    assert.equal(validateCoordinates(91, 0).ok, false);
    assert.equal(validateCoordinates(0, -181).ok, false);
    assert.equal(validateCoordinates("bad", 0).ok, false);
    assert.equal(validateCoordinates("", 0).ok, false);
    assert.equal(validateCoordinates(true, 0).ok, false);
  });

  it("validates manual AQI entries", () => {
    assert.deepEqual(validateManualAqi(0), { ok: true, value: 0 });
    assert.deepEqual(validateManualAqi("250.4"), { ok: true, value: 250 });
    assert.equal(validateManualAqi(-1).ok, false);
    assert.equal(validateManualAqi(501).ok, false);
    assert.equal(validateManualAqi(Number.NaN).ok, false);
  });

  it("validates household profiles and rejects >24h or invalid fields", () => {
    const valid = makeProfile({ commuteMinutes: 60, outdoorMinutes: 60, hoursAtHome: 12 });
    assert.equal(validateHouseholdProfile(valid).ok, true);
    assert.equal(validateHouseholdProfile(null).ok, false);
    assert.equal(validateHouseholdProfile([]).ok, false);

    assert.equal(validateHouseholdProfile({ ...valid, sensitivities: null }).ok, false);
    assert.equal(
      validateHouseholdProfile({
        ...valid,
        sensitivities: { ...valid.sensitivities, children: "yes" },
      }).ok,
      false,
    );
    assert.equal(validateHouseholdProfile({ ...valid, commuteMode: "jetpack" }).ok, false);
    assert.equal(validateHouseholdProfile({ ...valid, commuteMinutes: -5 }).ok, false);
    assert.equal(validateHouseholdProfile({ ...valid, outdoorMinutes: 2000 }).ok, false);
    assert.equal(validateHouseholdProfile({ ...valid, hoursAtHome: 25 }).ok, false);
    assert.equal(validateHouseholdProfile({ ...valid, communitySize: 0 }).ok, false);
    assert.equal(
      validateHouseholdProfile({ ...valid, commuteMinutes: 120, outdoorMinutes: 120, hoursAtHome: 21 }).ok,
      false,
    );
  });
});

describe("AI validators", () => {
  const baseContext = {
    locationLabel: "Delhi, India",
    currentAqi: 210,
    tier: "very_unhealthy",
    bestWindow: { startTime: "2026-11-29T13:00", endTime: "2026-11-29T15:00", meanAqi: 130 },
    worstWindow: null,
    sensitivities: {
      children: true,
      olderAdults: false,
      respiratoryOrHeart: false,
      pregnancy: false,
    },
    actions: [{ id: "run-hepa", title: "Run HEPA purifier", group: "indoor" }],
    selectedIds: ["run-hepa"],
  };

  it("accepts valid plan-explain, briefing, and assistant payloads", () => {
    assert.equal(validatePlanExplainBody({ context: baseContext }).ok, true);
    assert.equal(validateBriefingBody({ context: baseContext }).ok, true);
    assert.equal(
      validateAssistantBody({
        context: baseContext,
        message: "Should kids play outside?",
        history: [{ role: "user", text: "Hi" }],
      }).ok,
      true,
    );
  });

  it("rejects malformed AI payloads", () => {
    assert.equal(validatePlanExplainBody(null).ok, false);
    assert.equal(validateBriefingBody("bad").ok, false);
    assert.equal(validatePlanExplainBody({ context: null }).ok, false);
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, locationLabel: "" } }).ok, false);
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, bestWindow: "bad" } }).ok, false);
    assert.equal(
      validatePlanExplainBody({ context: { ...baseContext, bestWindow: { startTime: "", endTime: "", meanAqi: 10 } } }).ok,
      false,
    );
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, sensitivities: null } }).ok, false);
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, actions: "bad" } }).ok, false);
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, actions: [null] } }).ok, false);
    assert.equal(
      validatePlanExplainBody({ context: { ...baseContext, actions: [{ id: "", title: "x", group: "indoor" }] } }).ok,
      false,
    );
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, selectedIds: "bad" } }).ok, false);
    assert.equal(validatePlanExplainBody({ context: { ...baseContext, selectedIds: [""] } }).ok, false);
    assert.equal(validateAssistantBody(null).ok, false);
    assert.equal(validateAssistantBody({ context: baseContext, message: "   " }).ok, false);
    assert.equal(
      validateAssistantBody({
        context: baseContext,
        message: "ok",
        history: "bad",
      }).ok,
      false,
    );
    assert.equal(
      validateAssistantBody({
        context: baseContext,
        message: "ok",
        history: [{ role: "system", text: "bad" }],
      }).ok,
      false,
    );
  });
});
