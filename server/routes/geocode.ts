/** Geocoding search route with validation, caching, and upstream error forwarding. */

import { Router, type NextFunction, type Request, type Response } from "express";
import { SERVER_LIMITS } from "../../shared/constants.ts";
import type { LocationSummary } from "../../shared/types.ts";
import { validateGeocodeQuery } from "../../shared/validation.ts";
import type { AirDataClient } from "../data/airClient.ts";
import { TtlCache } from "../data/cache.ts";
import { AppError } from "../middleware/errors.ts";

/** Create Express router handling GET /api/geocode?q=. */
export function createGeocodeRouter(airClient: AirDataClient): Router {
  const router = Router();
  const cache = new TtlCache<LocationSummary[]>(
    SERVER_LIMITS.cacheTtlMs,
    SERVER_LIMITS.cacheMaxEntries,
  );

  router.get("/api/geocode", async (req: Request, res: Response, next: NextFunction) => {
    const queryCheck = validateGeocodeQuery(req.query.q);
    if (!queryCheck.ok) {
      next(new AppError(400, "INVALID_QUERY", queryCheck.error));
      return;
    }
    const cacheKey = queryCheck.value.toLowerCase();
    const cached = cache.get(cacheKey);
    if (cached) {
      res.status(200).json({ results: cached, cached: true });
      return;
    }
    try {
      const results = await airClient.searchLocations(queryCheck.value);
      cache.set(cacheKey, results);
      res.status(200).json({ results, cached: false });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
