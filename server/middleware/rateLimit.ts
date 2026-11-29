/** Bounded per-IP token-bucket rate limiter for API routes. */

import type { NextFunction, Request, Response } from "express";
import { SERVER_LIMITS } from "../../shared/constants.ts";
import { AppError } from "./errors.ts";

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

/** Configuration for a token-bucket rate limiter instance. */
export interface RateLimitOptions {
  capacity: number;
  refillPerMinute: number;
  now?: () => number;
  maxBuckets?: number;
}

/** Create a bounded memory Express middleware limiting requests per client IP. */
export function createRateLimiter(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  const nowFn = options.now ?? Date.now;
  const maxBuckets = options.maxBuckets ?? SERVER_LIMITS.rateLimitMaxBuckets;
  const refillPerMs = options.refillPerMinute / 60000;

  return function rateLimitMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const key = req.ip || "unknown";
    const now = nowFn();

    let bucket = buckets.get(key);
    if (!bucket) {
      if (buckets.size >= maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
      bucket = { tokens: options.capacity, lastRefillMs: now };
      buckets.set(key, bucket);
    }

    const elapsed = Math.max(0, now - bucket.lastRefillMs);
    bucket.tokens = Math.min(options.capacity, bucket.tokens + elapsed * refillPerMs);
    bucket.lastRefillMs = now;

    if (bucket.tokens < 1) {
      next(new AppError(429, "RATE_LIMITED", "Too many requests. Please wait a moment before trying again."));
      return;
    }

    bucket.tokens -= 1;
    next();
  };
}
