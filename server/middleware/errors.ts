/** Central Express error class and standardized JSON error handler. */

import type { NextFunction, Request, Response } from "express";
import type { ApiErrorPayload } from "../../shared/types.ts";

/** Typed application error carrying HTTP status and stable machine code. */
export class AppError extends Error {
  public readonly status: number;
  public readonly code: string;

  public constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

function isBodyParseError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) {
    return false;
  }
  const record = err as Record<string, unknown>;
  return record.type === "entity.parse.failed" || record.type === "entity.too.large";
}

function getStatusCode(err: unknown): number {
  if (err instanceof AppError) {
    return err.status;
  }
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = (err as Record<string, unknown>).status;
    if (status === 413) {
      return 413;
    }
  }
  return 400;
}

/** Express error-handling middleware returning a uniform error envelope without stack traces. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  void _next;
  if (res.headersSent) {
    return;
  }
  if (err instanceof AppError) {
    const body: ApiErrorPayload = { error: err.message, code: err.code };
    res.status(err.status).json(body);
    return;
  }
  if (isBodyParseError(err)) {
    const status = getStatusCode(err);
    const code = status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON";
    const message =
      status === 413 ? "Request payload exceeds the allowed size limit." : "Malformed JSON payload.";
    res.status(status).json({ error: message, code });
    return;
  }
  res.status(500).json({ error: "Unexpected server error.", code: "INTERNAL_ERROR" });
}
