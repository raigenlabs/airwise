import { useCallback, useEffect, useRef, useState } from "react";
import type { AirQualityReading, LocationSummary } from "@shared/types.ts";
import { validateManualAqi } from "@shared/validation.ts";

/** Air quality fetch lifecycle status. */
export type AirStatus = "idle" | "loading" | "ready" | "error";

/** Return contract for useAirQuality hook. */
export interface UseAirQualityResult {
  reading: AirQualityReading | null;
  status: AirStatus;
  error: string | null;
  fetchForLocation: (loc: LocationSummary) => Promise<void>;
  applyManualAqi: (rawAqi: string | number, label: string) => string | null;
}

const AIR_UNREACHABLE_MSG =
  "Live air-quality service is unreachable. Enter an AQI value manually to continue.";

function createManualReading(aqi: number, label: string): AirQualityReading {
  const cleanLabel = label.trim() || "Manual location";
  const nowIso = new Date().toISOString();
  return {
    location: {
      name: cleanLabel,
      region: "",
      country: "Manual entry",
      lat: 0,
      lon: 0,
      timezone: "local",
    },
    currentAqi: aqi,
    observedAt: nowIso.slice(0, 16),
    fetchedAt: nowIso,
    source: "manual",
    pollutants: { pm25: null, pm10: null, no2: null, o3: null },
    hourly: [],
  };
}

async function fetchReadingFromApi(
  fetchImpl: typeof fetch,
  loc: LocationSummary,
  signal: AbortSignal,
): Promise<AirQualityReading | null> {
  const params = new URLSearchParams({
    lat: String(loc.lat),
    lon: String(loc.lon),
    name: loc.name,
    region: loc.region,
    country: loc.country,
  });
  const res = await fetchImpl(`/api/air-quality?${params.toString()}`, { signal });
  if (!res.ok) {
    return null;
  }
  return (await res.json()) as AirQualityReading;
}

/** Abortable air quality data fetcher with manual AQI entry fallback. */
export function useAirQuality(fetchImpl: typeof fetch = fetch): UseAirQualityResult {
  const [reading, setReading] = useState<AirQualityReading | null>(null);
  const [status, setStatus] = useState<AirStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchForLocation = useCallback(
    async (loc: LocationSummary): Promise<void> => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("loading");
      setError(null);

      try {
        const data = await fetchReadingFromApi(fetchImpl, loc, controller.signal);
        if (controller.signal.aborted) return;
        if (!data) {
          setStatus("error");
          setError(AIR_UNREACHABLE_MSG);
          return;
        }
        setReading(data);
        setStatus("ready");
      } catch {
        if (controller.signal.aborted) return;
        setStatus("error");
        setError(AIR_UNREACHABLE_MSG);
      }
    },
    [fetchImpl],
  );

  const applyManualAqi = useCallback((rawAqi: string | number, label: string): string | null => {
    const check = validateManualAqi(rawAqi);
    if (!check.ok) {
      return check.error;
    }
    setReading(createManualReading(check.value, label));
    setStatus("ready");
    setError(null);
    return null;
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  return { reading, status, error, fetchForLocation, applyManualAqi };
}
