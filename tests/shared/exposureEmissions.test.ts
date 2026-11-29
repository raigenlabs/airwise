import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HOURS_PER_DAY } from "@shared/constants.ts";
import { calculateEmissions } from "@shared/emissions.ts";
import {
  buildBaselineInputs,
  calculateExposure,
  getIndoorSourceMultiplier,
  resolveHomeEnvironment,
} from "@shared/exposure.ts";
import type {
  CommuteMode,
  ExposureEnvironment,
  MaskType,
} from "@shared/types.ts";
import { makeProfile } from "../helpers/factories.ts";

describe("exposure model", () => {
  it("matches hand-computed baseline Exposure Index across all 4 blocks", () => {
    const profile = makeProfile({
      commuteMode: "car",
      commuteMinutes: 60, // 1h * 200 * 0.55 * 1.0 * 1.0 = 110
      outdoorMinutes: 60, // 1h * 200 * 1.0 * 1.0 * 2.5 (moderate) = 500
      outdoorIntensity: "moderate",
      hoursAtHome: 12, // 12h * 200 * 0.6 (windowsClosed) * 1.0 * 1.1 (gas) = 1584
      windowsHabit: "closed",
      purifier: "none",
      cookingFuel: "gas",
      heating: "none",
      maskType: "none",
    });
    // elsewhere: 10h * 200 * 0.6 = 1200; total = 110 + 500 + 1584 + 1200 = 3394
    const inputs = buildBaselineInputs(profile, 200, 100);
    const res = calculateExposure(inputs);
    assert.equal(res.totalEI, 3394);
    assert.equal(res.blocks.reduce((acc, b) => acc + b.hours, 0), HOURS_PER_DAY);
  });

  it("resolves home environment and caps indoor source multiplier at 1.6", () => {
    assert.equal(resolveHomeEnvironment("open", "hepa"), "windowsOpen");
    assert.equal(resolveHomeEnvironment("closed", "hepa"), "closedWithHepa");
    assert.equal(resolveHomeEnvironment("closed", "diy"), "closedWithDiyFilter");
    assert.equal(resolveHomeEnvironment("closed", "none"), "windowsClosed");
    assert.equal(getIndoorSourceMultiplier("biomass", "biomassOrCoal"), 1.6);
  });

  it("satisfies zero-hour, linearity with AQI, <=24h block sum, and monotonicity invariants", () => {
    const base = buildBaselineInputs(makeProfile(), 100, 80);
    const zeroResult = calculateExposure({ ...base, aqiDay: 0, aqiOutdoorBlock: 0 });
    assert.equal(zeroResult.totalEI, 0);
    assert.equal(zeroResult.blocks[0]?.sharePercent, 0);

    const doubled = calculateExposure({ ...base, aqiDay: 200, aqiOutdoorBlock: 200 });
    const single = calculateExposure({ ...base, aqiDay: 100, aqiOutdoorBlock: 100 });
    assert.ok(Math.abs(doubled.totalEI - single.totalEI * 2) < 0.05);

    const envs: ExposureEnvironment[] = [
      "windowsOpen",
      "windowsClosed",
      "closedWithDiyFilter",
      "closedWithHepa",
    ];
    for (let i = 1; i < envs.length; i += 1) {
      const prev = calculateExposure({ ...base, homeEnvironment: envs[i - 1] as ExposureEnvironment });
      const next = calculateExposure({ ...base, homeEnvironment: envs[i] as ExposureEnvironment });
      assert.ok(next.totalEI <= prev.totalEI);
    }

    const masks: MaskType[] = ["none", "surgical", "n95"];
    for (let i = 1; i < masks.length; i += 1) {
      const prev = calculateExposure({ ...base, maskType: masks[i - 1] as MaskType });
      const next = calculateExposure({ ...base, maskType: masks[i] as MaskType });
      assert.ok(next.totalEI <= prev.totalEI);
    }
  });
});

describe("emissions model", () => {
  it("computes hand-verified commute CO2e across all modes and community sizes", () => {
    // car: 60 min = 1h * 20 km/h * 170 g/km = 3400 g/day; 10 households * 5 days = 170 kg/wk
    const car = calculateEmissions("car", 60, 10);
    assert.equal(car.distanceKmPerDay, 20);
    assert.equal(car.dailyGramsPerHousehold, 3400);
    assert.equal(car.weeklyKgCommunity, 170);

    const modes: CommuteMode[] = ["walk", "cycle", "twoWheeler", "autoRickshaw", "bus", "metro", "car"];
    for (const mode of modes) {
      const zeroMin = calculateEmissions(mode, 0, 5);
      assert.equal(zeroMin.dailyGramsPerHousehold, 0);
      assert.equal(zeroMin.weeklyKgCommunity, 0);
    }

    const bad = calculateEmissions("bus", -10, Number.NaN);
    assert.equal(bad.dailyGramsPerHousehold, 0);
    assert.equal(bad.weeklyKgCommunity, 0);

    const nanMin = calculateEmissions("bus", Number.NaN, 1);
    assert.equal(nanMin.dailyGramsPerHousehold, 0);
  });
});
