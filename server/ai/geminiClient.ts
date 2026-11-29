/** Server-only Gemini API client wrapper; the ONLY file importing @google/genai. */

import { GoogleGenAI, Type } from "@google/genai";
import { SERVER_LIMITS } from "../../shared/constants.ts";
import type { ChatMessage } from "../../shared/types.ts";
import { AppError } from "../middleware/errors.ts";

const GEMINI_MODEL = "gemini-4-hydrogen";
const ERR_AI_UNAVAILABLE = "AI service is not configured.";

/** Minimal subset of GoogleGenAI SDK surface used by AirWise for clean DI. */
export interface GeminiSdkLike {
  models: {
    generateContent: (params: Record<string, unknown>) => Promise<{ text?: string }>;
    generateContentStream: (params: Record<string, unknown>) => Promise<AsyncIterable<{ text?: string }>>;
  };
  chats: {
    create: (params: Record<string, unknown>) => {
      sendMessageStream: (params: { message: string }) => Promise<AsyncIterable<{ text?: string }>>;
    };
  };
}

/** Parameters for streaming single-turn text generation. */
export interface StreamTextParams {
  systemInstruction: string;
  userPrompt: string;
  onChunk: (text: string) => void;
  signal?: AbortSignal;
}

/** Parameters for streaming multi-turn chat generation. */
export interface StreamChatParams {
  systemInstruction: string;
  history: readonly ChatMessage[];
  message: string;
  onChunk: (text: string) => void;
  signal?: AbortSignal;
}

/** Narrow AI client interface injected into Express routes for testability. */
export interface AiClient {
  isAvailable: () => boolean;
  generatePlanRationales: (
    systemInstruction: string,
    userPrompt: string,
    signal?: AbortSignal,
  ) => Promise<unknown>;
  streamText: (params: StreamTextParams) => Promise<void>;
  streamChat: (params: StreamChatParams) => Promise<void>;
}

function linkTimeoutSignal(external?: AbortSignal): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SERVER_LIMITS.aiTimeoutMs);
  const onAbort = (): void => controller.abort();
  if (external) {
    if (external.aborted) {
      controller.abort();
    } else {
      external.addEventListener("abort", onAbort, { once: true });
    }
  }
  return {
    signal: controller.signal,
    cleanup: (): void => {
      clearTimeout(timer);
      external?.removeEventListener("abort", onAbort);
    },
  };
}

function buildClient(apiKey: string | undefined): GeminiSdkLike | null {
  const trimmed = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!trimmed) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: trimmed,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  }) as unknown as GeminiSdkLike;
}

function requireSdk(sdk: GeminiSdkLike | null): GeminiSdkLike {
  if (!sdk) {
    throw new AppError(503, "AI_UNAVAILABLE", ERR_AI_UNAVAILABLE);
  }
  return sdk;
}

async function runGenerateRationales(
  sdk: GeminiSdkLike,
  systemInstruction: string,
  userPrompt: string,
  externalSignal?: AbortSignal,
): Promise<unknown> {
  const { signal, cleanup } = linkTimeoutSignal(externalSignal);
  try {
    const response = await sdk.models.generateContent({
      model: GEMINI_MODEL,
      contents: userPrompt,
      config: {
        systemInstruction,
        abortSignal: signal,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
            required: ["id", "rationale"],
          },
        },
      },
    });
    return JSON.parse(response.text?.trim() ?? "[]") as unknown;
  } finally {
    cleanup();
  }
}

async function runStreamText(sdk: GeminiSdkLike, params: StreamTextParams): Promise<void> {
  const { signal, cleanup } = linkTimeoutSignal(params.signal);
  try {
    const stream = await sdk.models.generateContentStream({
      model: GEMINI_MODEL,
      contents: params.userPrompt,
      config: { systemInstruction: params.systemInstruction, abortSignal: signal },
    });
    for await (const chunk of stream) {
      if (signal.aborted) break;
      if (chunk.text) params.onChunk(chunk.text);
    }
  } finally {
    cleanup();
  }
}

async function runStreamChat(sdk: GeminiSdkLike, params: StreamChatParams): Promise<void> {
  const { signal, cleanup } = linkTimeoutSignal(params.signal);
  try {
    const chat = sdk.chats.create({
      model: GEMINI_MODEL,
      history: params.history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.text }],
      })),
      config: { systemInstruction: params.systemInstruction, abortSignal: signal },
    });
    const stream = await chat.sendMessageStream({ message: params.message });
    for await (const chunk of stream) {
      if (signal.aborted) break;
      if (chunk.text) params.onChunk(chunk.text);
    }
  } finally {
    cleanup();
  }
}

/** Create an AiClient backed by Google GenAI SDK with a 30s timeout and safe unavailability handling. */
export function createGeminiClient(
  apiKey: string | undefined = process.env.GEMINI_API_KEY,
  injectedSdk?: GeminiSdkLike | null,
): AiClient {
  const sdk = injectedSdk !== undefined ? injectedSdk : buildClient(apiKey);
  return {
    isAvailable: (): boolean => sdk !== null,
    async generatePlanRationales(sys, prompt, sig) {
      return runGenerateRationales(requireSdk(sdk), sys, prompt, sig);
    },
    async streamText(params) {
      return runStreamText(requireSdk(sdk), params);
    },
    async streamChat(params) {
      return runStreamChat(requireSdk(sdk), params);
    },
  };
}

/** Default Gemini AI client used by production Express routes. */
export const defaultAiClient = createGeminiClient();
