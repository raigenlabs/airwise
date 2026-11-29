/** Streamed daily family and community briefing route using SSE and fallback text. */

import { Router, type Request, type Response } from "express";
import { validateBriefingBody, type BriefingRequest } from "../../shared/validationAi.ts";
import { buildFallbackBriefing } from "../ai/fallbacks.ts";
import type { AiClient } from "../ai/geminiClient.ts";
import { buildBriefingPrompt, buildSystemPrompt } from "../ai/prompts.ts";
import { sanitizeAiText } from "../ai/validateAiOutput.ts";
import { streamSseResponse, type SseWriter } from "../http/sse.ts";
import { withValidatedBody } from "../http/withValidatedBody.ts";

async function produceBriefing(
  aiClient: AiClient,
  body: BriefingRequest,
  writer: SseWriter,
  signal: AbortSignal,
): Promise<void> {
  if (!aiClient.isAvailable()) {
    writer.sendMeta({ source: "fallback" });
    writer.sendChunk(buildFallbackBriefing(body.context));
    return;
  }

  let emitted = false;
  try {
    await aiClient.streamText({
      systemInstruction: buildSystemPrompt("briefing"),
      userPrompt: buildBriefingPrompt(body.context),
      onChunk: (rawChunk: string): void => {
        const cleaned = sanitizeAiText(rawChunk);
        if (!cleaned) return;
        if (!emitted) {
          emitted = true;
          writer.sendMeta({ source: "ai" });
        }
        writer.sendChunk(rawChunk.replace(/<[^>]*>/g, ""));
      },
      signal,
    });
    if (!emitted && !writer.isClosed()) {
      writer.sendMeta({ source: "fallback" });
      writer.sendChunk(buildFallbackBriefing(body.context));
    }
  } catch {
    if (signal.aborted || writer.isClosed()) {
      return;
    }
    if (!emitted) {
      writer.sendMeta({ source: "fallback" });
      writer.sendChunk(buildFallbackBriefing(body.context));
      return;
    }
    writer.sendError("Streaming briefing interrupted.", "AI_STREAM_ERROR");
  }
}

/** Create Express router handling POST /api/briefing-stream. */
export function createBriefingRouter(aiClient: AiClient): Router {
  const router = Router();
  router.post(
    "/api/briefing-stream",
    withValidatedBody(validateBriefingBody, async (body: BriefingRequest, req: Request, res: Response) => {
      await streamSseResponse(req, res, (writer, signal) =>
        produceBriefing(aiClient, body, writer, signal),
      );
    }),
  );
  return router;
}
