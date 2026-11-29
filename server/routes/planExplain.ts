/** Personalized per-action rationale endpoint with strict validation and template fallback. */

import { Router, type Request, type Response } from "express";
import type { PlanExplainResponse } from "../../shared/types.ts";
import { validatePlanExplainBody, type PlanExplainRequest } from "../../shared/validationAi.ts";
import type { AiClient } from "../ai/geminiClient.ts";
import { buildFallbackRationales } from "../ai/fallbacks.ts";
import { buildPlanExplainPrompt, buildSystemPrompt } from "../ai/prompts.ts";
import { validatePlanRationales } from "../ai/validateAiOutput.ts";
import { withValidatedBody } from "../http/withValidatedBody.ts";

/** Create Express router handling POST /api/plan-explain. */
export function createPlanExplainRouter(aiClient: AiClient): Router {
  const router = Router();

  router.post(
    "/api/plan-explain",
    withValidatedBody(validatePlanExplainBody, async (body: PlanExplainRequest, req: Request, res: Response) => {
      const { actions } = body.context;
      if (!aiClient.isAvailable() || actions.length === 0) {
        const fallbackPayload: PlanExplainResponse = {
          rationales: buildFallbackRationales(actions),
          source: "fallback",
        };
        res.status(200).json(fallbackPayload);
        return;
      }

      const controller = new AbortController();
      const onClose = (): void => controller.abort();
      req.on("close", onClose);

      try {
        const raw = await aiClient.generatePlanRationales(
          buildSystemPrompt("explain"),
          buildPlanExplainPrompt(body.context),
          controller.signal,
        );
        const payload: PlanExplainResponse = {
          rationales: validatePlanRationales(raw, actions),
          source: "ai",
        };
        res.status(200).json(payload);
      } catch {
        const fallbackPayload: PlanExplainResponse = {
          rationales: buildFallbackRationales(actions),
          source: "fallback",
        };
        res.status(200).json(fallbackPayload);
      } finally {
        req.off("close", onClose);
      }
    }),
  );

  return router;
}
