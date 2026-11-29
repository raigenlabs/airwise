/** Route wrapper validating request bodies before invoking Express handlers. */

import type { NextFunction, Request, Response } from "express";
import type { ValidationResult } from "../../shared/result.ts";
import { AppError } from "../middleware/errors.ts";

/** Wrap an Express route handler with synchronous body validation and error forwarding. */
export function withValidatedBody<T>(
  validator: (raw: unknown) => ValidationResult<T>,
  handler: (body: T, req: Request, res: Response) => Promise<void> | void,
) {
  return async function validatedRoute(req: Request, res: Response, next: NextFunction): Promise<void> {
    const parsed = validator(req.body);
    if (!parsed.ok) {
      next(new AppError(400, "INVALID_INPUT", parsed.error));
      return;
    }
    try {
      await handler(parsed.value, req, res);
    } catch (err) {
      next(err);
    }
  };
}
