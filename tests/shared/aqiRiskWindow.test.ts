import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyAqi, computeMeanAqi, getAqiCategoryMeta } from "@shared/aqi.ts";
import { DAYTIME_WINDOW_BOUNDS } from "@shared/constants.ts";
import { computeRiskTier, getTierGuidance, hasSensitiveHouseholdMember } from "@shared/risk.ts";
import { findWindow, parseLocalHour } from "@shared/window.ts";
import type { HourlyPoint, SensitivityFlag } from "@shared/types.ts";

const NO_SENSITIVE: Record<SensitivityFlag, boolean> = {
  children: false,
  olderAdults: false,
  respiratoryOrHeart: false,
  pregnancy: false,
};

describe("aqi classification", () => {
  it("classifies every US AQI boundary accurately", () => {
    assert.equal(classifyAqi(0), "good");
    assert.equal(classifyAqi(50), "good");
    assert.equal(classifyAqi(51), "moderate");
    assert.equal(classifyAqi(100), "moderate");
    assert.equal(classifyAqi(101), "usg");
    assert.equal(classifyAqi(150), "usg");
    assert.equal(classifyAqi(151), "unhealthy");
    assert.equal(classifyAqi(200), "unhealthy");
    assert.equal(classifyAqi(201), "very_unhealthy");
    assert.equal(classifyAqi(300), "very_unhealthy");
    assert.equal(classifyAqi(301), "hazardous");
    assert.equal(classifyAqi(650), "hazardous");
  });

  it("handles null, undefined, NaN, and negative values safely", () => {
    assert.equal(classifyAqi(null), null);
    assert.equal(classifyAqi(undefined), null);
    assert.equal(classifyAqi(Number.NaN), null);
    assert.equal(classifyAqi(Number.POSITIVE_INFINITY), null);
    assert.equal(classifyAqi(-1), null);
  });

  it("returns category metadata and computes 24h mean with fallback", () => {
    assert.equal(getAqiCategoryMeta("usg").shortLabel, "Sensitive Groups");
    const hourly: HourlyPoint[] = [
      { time: "2026-11-29T08:00", aqi: 100 },
      { time: "2026-11-29T09:00", aqi: null },
      { time: "2026-11-29T10:00", aqi: 200 },
    ];
    assert.equal(computeMeanAqi(hourly, 90), 150);
    assert.equal(computeMeanAqi([{ time: "2026-11-29T08:00", aqi: null }], 175), 175);
    assert.equal(computeMeanAqi([], -10), 0);
  });
});

describe("risk evaluation", () => {
  it("detects sensitivity flags and escalates Moderate+ by one tier capped at hazardous", () => {
    assert.equal(hasSensitiveHouseholdMember(NO_SENSITIVE), false);
    const sensitive = { ...NO_SENSITIVE, children: true };
    assert.equal(hasSensitiveHouseholdMember(sensitive), true);

    assert.equal(computeRiskTier(null, sensitive), null);
    assert.deepEqual(computeRiskTier(40, sensitive), {
      tier: "good",
      baseCategory: "good",
      sensitiveBumped: false,
    });
    assert.deepEqual(computeRiskTier(80, sensitive), {
      tier: "usg",
      baseCategory: "moderate",
      sensitiveBumped: true,
    });
    assert.deepEqual(computeRiskTier(250, sensitive), {
      tier: "hazardous",
      baseCategory: "very_unhealthy",
      sensitiveBumped: true,
    });
    assert.deepEqual(computeRiskTier(350, sensitive), {
      tier: "hazardous",
      baseCategory: "hazardous",
      sensitiveBumped: false,
    });
    assert.equal(getTierGuidance("hazardous").tier, "hazardous");
  });
});

describe("window finder", () => {
  it("parses naive local ISO hours without timezone shifts", () => {
    assert.equal(parseLocalHour("2026-11-29T00:00"), 0);
    assert.equal(parseLocalHour("2026-11-29T23:30"), 23);
    assert.equal(parseLocalHour("bad"), null);
    assert.equal(parseLocalHour("2026-11-29T24:00"), null);
    assert.equal(parseLocalHour("2026-11-29Tab:00"), null);
  });

  it("finds earliest best and worst windows, skipping nulls and out-of-bounds hours", () => {
    const hourly: HourlyPoint[] = [
      { time: "2026-11-29T05:00", aqi: 10 }, // outside 6..22
      { time: "2026-11-29T06:00", aqi: 200 },
      { time: "2026-11-29T07:00", aqi: 200 },
      { time: "2026-11-29T08:00", aqi: null },
      { time: "2026-11-29T09:00", aqi: 80 },
      { time: "2026-11-29T10:00", aqi: 80 },
      { time: "2026-11-29T11:00", aqi: 80 },
      { time: "2026-11-29T12:00", aqi: 80 }, // tie for best: earliest 09:00-11:00 wins
      { time: "2026-11-29T23:00", aqi: 400 }, // outside bounds
    ];
    assert.deepEqual(findWindow(hourly, 2, DAYTIME_WINDOW_BOUNDS, "best"), {
      startTime: "2026-11-29T09:00",
      endTime: "2026-11-29T11:00",
      meanAqi: 80,
    });
    assert.deepEqual(findWindow(hourly, 2, DAYTIME_WINDOW_BOUNDS, "worst"), {
      startTime: "2026-11-29T06:00",
      endTime: "2026-11-29T08:00",
      meanAqi: 200,
    });
  });

  it("handles midnight date rollover, whole-day-high, empty, and insufficient valid hours", () => {
    assert.equal(findWindow([], 2, DAYTIME_WINDOW_BOUNDS, "best"), null);
    assert.equal(findWindow([{ time: "2026-11-29T10:00", aqi: 100 }], 2, DAYTIME_WINDOW_BOUNDS, "best"), null);
    assert.equal(
      findWindow(
        [
          { time: "2026-11-29T10:00", aqi: 100 },
          { time: "2026-11-29T11:00", aqi: null },
        ],
        2,
        DAYTIME_WINDOW_BOUNDS,
        "best",
      ),
      null,
    );
    const midnightSpan: HourlyPoint[] = [
      { time: "2026-11-29T23:00", aqi: 120 },
      { time: "2026-11-30T00:00", aqi: 110 },
    ];
    assert.deepEqual(findWindow(midnightSpan, 2, { fromHour: 0, toHour: 23 }, "best"), {
      startTime: "2026-11-29T23:00",
      endTime: "2026-11-30T01:00",
      meanAqi: 115,
    });
  });
});
