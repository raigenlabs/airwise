import { useCallback, useEffect, useRef, useState } from "react";
import type { LocationSummary } from "@shared/types.ts";
import { validateGeocodeQuery } from "@shared/validation.ts";

/** Geocoding lookup lifecycle status. */
export type GeocodeStatus = "idle" | "loading" | "success" | "error";

/** Return contract for useGeocode hook. */
export interface UseGeocodeResult {
  results: LocationSummary[];
  status: GeocodeStatus;
  error: string | null;
  searchNow: (rawQuery: string) => Promise<void>;
  scheduleSearch: (rawQuery: string) => void;
  clearError: () => void;
}

const DEBOUNCE_MS = 300;

interface GeocodeOutcome {
  status: GeocodeStatus;
  results?: LocationSummary[];
  error: string | null;
}

async function runGeocodeRequest(
  fetchImpl: typeof fetch,
  query: string,
  signal: AbortSignal,
): Promise<GeocodeOutcome> {
  try {
    const params = new URLSearchParams({ q: query });
    const res = await fetchImpl(`/api/geocode?${params.toString()}`, { signal });
    if (!res.ok) {
      return {
        status: "error",
        error: "Could not look up locations right now. You can enter AQI manually below.",
      };
    }
    const json = (await res.json()) as { results?: LocationSummary[] };
    return {
      status: "success",
      results: Array.isArray(json.results) ? json.results : [],
      error: null,
    };
  } catch {
    return {
      status: "error",
      error: "Location search failed. You can enter AQI manually below.",
    };
  }
}

/** Debounced and abortable location search calling GET /api/geocode. */
export function useGeocode(fetchImpl: typeof fetch = fetch): UseGeocodeResult {
  const [results, setResults] = useState<LocationSummary[]>([]);
  const [status, setStatus] = useState<GeocodeStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPending = useCallback((): void => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const searchNow = useCallback(
    async (rawQuery: string): Promise<void> => {
      cancelPending();
      const check = validateGeocodeQuery(rawQuery);
      if (!check.ok) {
        setStatus("error");
        setError(check.error);
        setResults([]);
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("loading");
      setError(null);

      const outcome = await runGeocodeRequest(fetchImpl, check.value, controller.signal);
      if (controller.signal.aborted) return;
      if (outcome.results) setResults(outcome.results);
      setStatus(outcome.status);
      setError(outcome.error);
    },
    [cancelPending, fetchImpl],
  );

  const scheduleSearch = useCallback(
    (rawQuery: string): void => {
      cancelPending();
      if (rawQuery.trim().length < 2) {
        setResults([]);
        setStatus("idle");
        setError(null);
        return;
      }
      timerRef.current = setTimeout(() => void searchNow(rawQuery), DEBOUNCE_MS);
    },
    [cancelPending, searchNow],
  );

  const clearError = useCallback((): void => setError(null), []);
  useEffect(() => cancelPending, [cancelPending]);

  return { results, status, error, searchNow, scheduleSearch, clearError };
}
