/** Express application factory wiring security headers, rate limits, data/AI routes, and error handling. */

import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { SERVER_LIMITS } from "../shared/constants.ts";
import { defaultAiClient, type AiClient } from "./ai/geminiClient.ts";
import { defaultAirClient, type AirDataClient } from "./data/airClient.ts";
import { AppError, errorHandler } from "./middleware/errors.ts";
import { createRateLimiter } from "./middleware/rateLimit.ts";
import { createSecurityMiddleware } from "./middleware/security.ts";
import { createAirQualityRouter } from "./routes/airQuality.ts";
import { createAssistantRouter } from "./routes/assistant.ts";
import { createBriefingRouter } from "./routes/briefing.ts";
import { createGeocodeRouter } from "./routes/geocode.ts";
import { createHealthRouter } from "./routes/health.ts";
import { createPlanExplainRouter } from "./routes/planExplain.ts";

/** Injectable dependencies and runtime flags for createApp. */
export interface AppDependencies {
  aiClient?: AiClient;
  airClient?: AirDataClient;
  isProduction?: boolean;
  rateLimitNow?: () => number;
  aiBucketCapacity?: number;
  dataBucketCapacity?: number;
}

/** Construct the configured AirWise Express app without starting a network listener. */
export function createApp(deps: AppDependencies = {}): Express {
  const aiClient = deps.aiClient ?? defaultAiClient;
  const airClient = deps.airClient ?? defaultAirClient;
  const isProduction = deps.isProduction ?? process.env.NODE_ENV === "production";

  const app = express();
  app.disable("x-powered-by");
  app.use(createSecurityMiddleware(isProduction));
  app.use(express.json({ limit: SERVER_LIMITS.jsonBodyLimit }));

  const dataLimiter = createRateLimiter({
    capacity: deps.dataBucketCapacity ?? SERVER_LIMITS.dataBucketCapacity,
    refillPerMinute: SERVER_LIMITS.dataBucketRefillPerMinute,
    now: deps.rateLimitNow,
  });
  const aiLimiter = createRateLimiter({
    capacity: deps.aiBucketCapacity ?? SERVER_LIMITS.aiBucketCapacity,
    refillPerMinute: SERVER_LIMITS.aiBucketRefillPerMinute,
    now: deps.rateLimitNow,
  });

  app.use(createHealthRouter());
  app.use("/api/geocode", dataLimiter);
  app.use("/api/air-quality", dataLimiter);
  app.use(createGeocodeRouter(airClient));
  app.use(createAirQualityRouter(airClient));

  app.use("/api/plan-explain", aiLimiter);
  app.use("/api/briefing-stream", aiLimiter);
  app.use("/api/assistant-stream", aiLimiter);
  app.use(createPlanExplainRouter(aiClient));
  app.use(createBriefingRouter(aiClient));
  app.use(createAssistantRouter(aiClient));

  app.use("/api", (_req: Request, _res: Response, next: NextFunction) => {
    next(new AppError(404, "NOT_FOUND", "API endpoint not found."));
  });

  app.use(errorHandler);
  return app;
}
