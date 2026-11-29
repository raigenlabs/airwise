/** Fixed-host Open-Meteo geocoding and air-quality client with strict schema guards. */

import { HOURS_PER_DAY, SERVER_LIMITS } from "../../shared/constants.ts";
import { roundCoarseCoord, sanitizeStr } from "../../shared/sanitize.ts";
import type { AirQualityReading, HourlyPoint, LocationSummary } from "../../shared/types.ts";
import { AppError } from "../middleware/errors.ts";

const GEOCODE_HOST = "https://geocoding-api.open-meteo.com/v1/search";
const AIR_QUALITY_HOST = "https://air-quality-api.open-meteo.com/v1/air-quality";
const UPSTREAM_ERR_MSG = "Air quality data service is currently unavailable.";

/** Interface for geocoding and air quality data fetching (injected into createApp). */
export interface AirDataClient {
  searchLocations: (query: string) => Promise<LocationSummary[]>;
  fetchAirQuality: (
    lat: number,
    lon: number,
    locationMeta?: Partial<LocationSummary>,
  ) => Promise<AirQualityReading>;
}

/** Function signature matching global fetch for dependency injection. */
export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function asNullableFinite(val: unknown): number | null {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function parseGeocodeItem(item: unknown): LocationSummary | null {
  if (!isPlainRecord(item)) {
    return null;
  }
  const name = sanitizeStr(item.name, 80);
  const country = sanitizeStr(item.country, 80);
  const region = sanitizeStr(item.admin1, 80);
  const timezone = sanitizeStr(item.timezone, 60) || "auto";
  const lat = asNullableFinite(item.latitude);
  const lon = asNullableFinite(item.longitude);
  if (!name || lat === null || lon === null) {
    return null;
  }
  return {
    name,
    region,
    country,
    lat: roundCoarseCoord(lat),
    lon: roundCoarseCoord(lon),
    timezone,
  };
}

/** Validate and normalize raw Open-Meteo geocoding JSON payload. */
export function parseGeocodeResponse(raw: unknown): LocationSummary[] {
  if (!isPlainRecord(raw)) {
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  }
  if (raw.results === undefined) {
    return [];
  }
  if (!Array.isArray(raw.results)) {
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  }
  const locations: LocationSummary[] = [];
  for (const item of raw.results) {
    const parsed = parseGeocodeItem(item);
    if (parsed) {
      locations.push(parsed);
    }
  }
  return locations;
}

function sliceNext24Hours(times: unknown[], aqis: unknown[], observedAt: string): HourlyPoint[] {
  const points: HourlyPoint[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const t = times[i];
    if (typeof t !== "string" || t.length < 16) {
      continue;
    }
    const val = asNullableFinite(aqis[i]);
    points.push({
      time: t.slice(0, 16),
      aqi: val !== null && val >= 0 ? Math.round(val) : null,
    });
  }
  const hourPrefix = observedAt.slice(0, 13);
  const startIdx = points.findIndex((p) => p.time.slice(0, 13) >= hourPrefix);
  const offset = startIdx >= 0 ? startIdx : 0;
  return points.slice(offset, offset + HOURS_PER_DAY);
}

interface ValidatedRawAir {
  current: Record<string, unknown>;
  hourlyTimes: unknown[];
  hourlyAqis: unknown[];
  currentAqi: number;
  observedAt: string;
  lat: number;
  lon: number;
  timezone: string;
}

function assertRawSections(raw: unknown): {
  current: Record<string, unknown>;
  hourlyTimes: unknown[];
  hourlyAqis: unknown[];
  lat: number;
  lon: number;
  timezone: string;
} {
  if (!isPlainRecord(raw) || !isPlainRecord(raw.current) || !isPlainRecord(raw.hourly)) {
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  }
  const hourlyTimes = raw.hourly.time;
  const hourlyAqis = raw.hourly.us_aqi;
  const lat = asNullableFinite(raw.latitude);
  const lon = asNullableFinite(raw.longitude);
  const validArrays =
    Array.isArray(hourlyTimes) && Array.isArray(hourlyAqis) && hourlyTimes.length === hourlyAqis.length;
  if (!validArrays || lat === null || lon === null) {
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  }
  return {
    current: raw.current,
    hourlyTimes,
    hourlyAqis,
    lat,
    lon,
    timezone: sanitizeStr(raw.timezone, 60),
  };
}

function validateAirQualityShape(raw: unknown): ValidatedRawAir {
  const sections = assertRawSections(raw);
  const currentAqi = asNullableFinite(sections.current.us_aqi);
  const observedAt = sanitizeStr(sections.current.time, 25);
  if (currentAqi === null || currentAqi < 0 || !observedAt) {
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  }
  return { ...sections, currentAqi, observedAt };
}

/** Validate and normalize raw Open-Meteo air quality JSON payload. */
export function parseAirQualityResponse(
  raw: unknown,
  locationMeta: Partial<LocationSummary>,
  fetchedAtIso: string,
): AirQualityReading {
  const valid = validateAirQualityShape(raw);
  return {
    location: {
      name: sanitizeStr(locationMeta.name, 80) || "Selected location",
      region: sanitizeStr(locationMeta.region, 80),
      country: sanitizeStr(locationMeta.country, 80),
      lat: roundCoarseCoord(valid.lat),
      lon: roundCoarseCoord(valid.lon),
      timezone: valid.timezone || locationMeta.timezone || "auto",
    },
    currentAqi: Math.round(valid.currentAqi),
    observedAt: valid.observedAt,
    fetchedAt: fetchedAtIso,
    source: "open-meteo",
    pollutants: {
      pm25: asNullableFinite(valid.current.pm2_5),
      pm10: asNullableFinite(valid.current.pm10),
      no2: asNullableFinite(valid.current.nitrogen_dioxide),
      o3: asNullableFinite(valid.current.ozone),
    },
    hourly: sliceNext24Hours(valid.hourlyTimes, valid.hourlyAqis, valid.observedAt),
  };
}

async function fetchJsonWithTimeout(fetchImpl: FetchLike, url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SERVER_LIMITS.upstreamTimeoutMs);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) {
      throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
    }
    return (await response.json()) as unknown;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(502, "UPSTREAM_ERROR", UPSTREAM_ERR_MSG);
  } finally {
    clearTimeout(timer);
  }
}

/** Create an Open-Meteo backed AirDataClient with fixed hosts, timeouts, and schema guards. */
export function createOpenMeteoClient(
  fetchImpl: FetchLike = fetch,
  now: () => Date = () => new Date(),
): AirDataClient {
  return {
    async searchLocations(query: string): Promise<LocationSummary[]> {
      const params = new URLSearchParams({
        name: query,
        count: "5",
        language: "en",
        format: "json",
      });
      const raw = await fetchJsonWithTimeout(fetchImpl, `${GEOCODE_HOST}?${params.toString()}`);
      return parseGeocodeResponse(raw);
    },

    async fetchAirQuality(
      lat: number,
      lon: number,
      locationMeta: Partial<LocationSummary> = {},
    ): Promise<AirQualityReading> {
      const params = new URLSearchParams({
        latitude: String(roundCoarseCoord(lat)),
        longitude: String(roundCoarseCoord(lon)),
        current: "us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone",
        hourly: "us_aqi",
        forecast_days: "2",
        timezone: "auto",
      });
      const raw = await fetchJsonWithTimeout(fetchImpl, `${AIR_QUALITY_HOST}?${params.toString()}`);
      return parseAirQualityResponse(raw, locationMeta, now().toISOString());
    },
  };
}

/** Default production AirDataClient talking to fixed Open-Meteo hosts. */
export const defaultAirClient = createOpenMeteoClient();
