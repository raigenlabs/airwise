/** Health check route handler reporting server readiness. */

import { Router, type Request, type Response } from "express";

/** Create Express router exposing GET /api/health. */
export function createHealthRouter(): Router {
  const router = Router();
  router.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", service: "airwise" });
  });
  return router;
}
