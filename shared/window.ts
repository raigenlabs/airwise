/** Naive local-ISO window finder for best and worst contiguous forecast hours. */

import { HOURS_PER_DAY } from "./constants.ts";
import type { HourlyPoint, TimeWindow } from "./types.ts";

/** Bounds in local 24-hour clock hours [0..23]. */
export interface WindowBounds {
  fromHour: number;
  toHour: number;
}

/** Parse local hour (0-23) from naive ISO string "YYYY-MM-DDTHH:MM" without Date timezone conversion. */
export function parseLocalHour(isoLocal: string): number | null {
  if (typeof isoLocal !== "string" || isoLocal.length < 16 || isoLocal[10] !== "T") {
    return null;
  }
  const hourStr = isoLocal.slice(11, 13);
  const minStr = isoLocal.slice(14, 16);
  if (!/^\d{2}$/.test(hourStr) || !/^\d{2}$/.test(minStr)) {
    return null;
  }
  const hour = Number(hourStr);
  const minute = Number(minStr);
  if (hour < 0 || hour >= HOURS_PER_DAY || minute < 0 || minute > 59) {
    return null;
  }
  return hour;
}

function addOneHourNaive(isoLocal: string): string {
  const hour = parseLocalHour(isoLocal);
  if (hour === null) {
    return isoLocal;
  }
  const datePart = isoLocal.slice(0, 10);
  const minPart = isoLocal.slice(14, 16);
  const nextHour = (hour + 1) % HOURS_PER_DAY;
  return `${datePart}T${String(nextHour).padStart(2, "0")}:${minPart}`;
}

function scoreSlice(
  slice: readonly HourlyPoint[],
  bounds: WindowBounds,
): number | null {
  let sum = 0;
  for (const point of slice) {
    const hour = parseLocalHour(point.time);
    if (hour === null || hour < bounds.fromHour || hour > bounds.toHour) {
      return null;
    }
    if (point.aqi === null || !Number.isFinite(point.aqi) || point.aqi < 0) {
      return null;
    }
    sum += point.aqi;
  }
  return sum / slice.length;
}

function isBetterCandidate(
  candidate: number | null,
  bestMean: number | null,
  mode: "best" | "worst",
): candidate is number {
  if (candidate === null) {
    return false;
  }
  if (bestMean === null) {
    return true;
  }
  return mode === "best" ? candidate < bestMean : candidate > bestMean;
}

/** Find the earliest best (lowest AQI) or worst (highest AQI) contiguous window within local hour bounds. */
export function findWindow(
  hourly: readonly HourlyPoint[],
  durationHours: number,
  bounds: WindowBounds,
  mode: "best" | "worst",
): TimeWindow | null {
  if (!Number.isInteger(durationHours) || durationHours < 1 || hourly.length < durationHours) {
    return null;
  }
  let chosenMean: number | null = null;
  let chosenWindow: TimeWindow | null = null;

  for (let i = 0; i <= hourly.length - durationHours; i += 1) {
    const slice = hourly.slice(i, i + durationHours);
    const mean = scoreSlice(slice, bounds);
    if (isBetterCandidate(mean, chosenMean, mode)) {
      chosenMean = mean;
      const startTime = slice[0]?.time ?? "";
      const lastTime = slice[slice.length - 1]?.time ?? "";
      chosenWindow = {
        startTime,
        endTime: addOneHourNaive(lastTime),
        meanAqi: Math.round(mean),
      };
    }
  }

  return chosenWindow;
}
