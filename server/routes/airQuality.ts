/** Air quality lookup route with coarse coordinate validation, caching, and 502 handling. */

import { Router, type NextFunction, type Request, type Response } from "express";
import { SERVER_LIMITS } from "../../shared/constants.ts";
import { sanitizeStr } from "../../shared/sanitize.ts";
import type { AirQualityReading } from "../../shared/types.ts";
import { validateCoordinates } from "../../shared/validation.ts";
import type { AirDataClient } from "../data/airClient.ts";
import { TtlCache } from "../data/cache.ts";
import { AppError } from "../middleware/errors.ts";

/** Create Express router handling GET /api/air-quality?lat=&lon=. */
export function createAirQualityRouter(airClient: AirDataClient): Router {
  const router = Router();
  const cache = new TtlCache<AirQualityReading>(
    SERVER_LIMITS.cacheTtlMs,
    SERVER_LIMITS.cacheMaxEntries,
  );

  router.get("/api/air-quality", async (req: Request, res: Response, next: NextFunction) => {
    const coordCheck = validateCoordinates(req.query.lat, req.query.lon);
    if (!coordCheck.ok) {
      next(new AppError(400, "INVALID_COORDINATES", coordCheck.error));
      return;
    }

    const { lat, lon } = coordCheck.value;
    const name = sanitizeStr(req.query.name, 80);
    const region = sanitizeStr(req.query.region, 80);
    const country = sanitizeStr(req.query.country, 80);
    const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;

    const cached = cache.get(cacheKey);
    if (cached) {
      res.status(200).json({
        ...cached,
        location: {
          ...cached.location,
          name: name || cached.location.name,
          region: region || cached.location.region,
          country: country || cached.location.country,
        },
        cached: true,
      });
      return;
    }

    try {
      const reading = await airClient.fetchAirQuality(lat, lon, { name, region, country });
      cache.set(cacheKey, reading);
      res.status(200).json({ ...reading, cached: false });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
