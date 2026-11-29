/** Shared test factories for profiles, air readings, and contexts. */

import { DEFAULT_HOUSEHOLD_PROFILE } from "@shared/constants.ts";
import type { AirQualityReading, HouseholdProfile } from "@shared/types.ts";

/** Create a clean HouseholdProfile copy with optional overrides. */
export function makeProfile(overrides: Partial<HouseholdProfile> = {}): HouseholdProfile {
  return {
    ...DEFAULT_HOUSEHOLD_PROFILE,
    sensitivities: {
      ...DEFAULT_HOUSEHOLD_PROFILE.sensitivities,
      ...(overrides.sensitivities ?? {}),
    },
    ...overrides,
  };
}

/** Create a deterministic 24-hour AirQualityReading fixture. */
export function makeReading(overrides: Partial<AirQualityReading> = {}): AirQualityReading {
  const hourly = Array.from({ length: 24 }, (_, idx) => {
    const hour = String(idx).padStart(2, "0");
    return {
      time: `2026-11-29T${hour}:00`,
      aqi: 140 + (idx >= 12 && idx <= 15 ? -50 : 20),
    };
  });

  return {
    location: {
      name: "Delhi",
      region: "Delhi",
      country: "India",
      lat: 28.65,
      lon: 77.23,
      timezone: "Asia/Kolkata",
    },
    currentAqi: 185,
    observedAt: "2026-11-29T08:00",
    fetchedAt: "2026-11-29T08:05:00Z",
    source: "open-meteo",
    pollutants: {
      pm25: 118.4,
      pm10: 152.0,
      no2: 64.2,
      o3: 38.5,
    },
    hourly,
    ...overrides,
  };
}
