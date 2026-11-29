/** Grounded SSE assistant chat route with medical-emergency guardrails and fallback. */

import { Router, type Request, type Response } from "express";
import { EMERGENCY_REDIRECT_MESSAGE } from "../../shared/constants.ts";
import { validateAssistantBody, type AssistantRequest } from "../../shared/validationAi.ts";
import { buildFallbackAssistantReply } from "../ai/fallbacks.ts";
import type { AiClient } from "../ai/geminiClient.ts";
import {
  buildAssistantUserPrompt,
  buildSystemPrompt,
  isEmergencyOrMedicalQuery,
} from "../ai/prompts.ts";
import { sanitizeAiText } from "../ai/validateAiOutput.ts";
import { streamSseResponse, type SseWriter } from "../http/sse.ts";
import { withValidatedBody } from "../http/withValidatedBody.ts";

async function produceAssistantReply(
  aiClient: AiClient,
  body: AssistantRequest,
  writer: SseWriter,
  signal: AbortSignal,
): Promise<void> {
  if (isEmergencyOrMedicalQuery(body.message)) {
    writer.sendMeta({ source: "fallback" });
    writer.sendChunk(EMERGENCY_REDIRECT_MESSAGE);
    return;
  }

  if (!aiClient.isAvailable()) {
    writer.sendMeta({ source: "fallback" });
    writer.sendChunk(buildFallbackAssistantReply(body.context, body.message));
    return;
  }

  let emitted = false;
  try {
    await aiClient.streamChat({
      systemInstruction: buildSystemPrompt("assistant"),
      history: body.history,
      message: buildAssistantUserPrompt(body.context, body.message),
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
      writer.sendChunk(buildFallbackAssistantReply(body.context, body.message));
    }
  } catch {
    if (signal.aborted || writer.isClosed()) {
      return;
    }
    if (!emitted) {
      writer.sendMeta({ source: "fallback" });
      writer.sendChunk(buildFallbackAssistantReply(body.context, body.message));
      return;
    }
    writer.sendError("Assistant stream interrupted.", "AI_STREAM_ERROR");
  }
}

/** Create Express router handling POST /api/assistant-stream. */
export function createAssistantRouter(aiClient: AiClient): Router {
  const router = Router();
  router.post(
    "/api/assistant-stream",
    withValidatedBody(validateAssistantBody, async (body: AssistantRequest, req: Request, res: Response) => {
      await streamSseResponse(req, res, (writer, signal) =>
        produceAssistantReply(aiClient, body, writer, signal),
      );
    }),
  );
  return router;
}
