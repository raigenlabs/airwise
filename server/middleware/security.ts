/** Security headers middleware including exact production CSP. */

import type { NextFunction, Request, Response } from "express";

/** Exact Content-Security-Policy enforced in production mode. */
export const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: https:; frame-ancestors 'self' https://*.google.com https://*.studio.google https://*.aistudio.google https://ai.studio https://*.run.app;";

/** Apply baseline security headers and production-only CSP on all HTTP responses. */
export function createSecurityMiddleware(isProduction: boolean) {
  return function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "geolocation=(), camera=(), microphone=()");
    if (isProduction) {
      res.setHeader("Content-Security-Policy", PRODUCTION_CSP);
    }
    next();
  };
}
