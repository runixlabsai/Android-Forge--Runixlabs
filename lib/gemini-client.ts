import { GoogleGenAI } from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-helium";

export class GeminiUnavailableError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 503, code = "GEMINI_UNAVAILABLE") {
    super(message);
    this.name = "GeminiUnavailableError";
    this.status = status;
    this.code = code;
  }
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getServerGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiUnavailableError(
      "GEMINI_API_KEY is not configured. Open Settings > Secrets to attach your API key.",
      503,
      "MISSING_API_KEY"
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

export function classifyGeminiError(err: unknown): {
  status: number;
  message: string;
  code: string;
} {
  if (err instanceof GeminiUnavailableError) {
    return { status: err.status, message: err.message, code: err.code };
  }
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message: "The API key was rejected. Check or update your API key in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      code: "QUOTA_EXCEEDED",
      message: "Gemini API quota exceeded. Retry shortly or switch to a billing-enabled key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: `Model '${DEFAULT_GEMINI_MODEL}' could not be reached. Verify API configuration.`,
    };
  }
  return {
    status: 500,
    code: "GEMINI_UPSTREAM_ERROR",
    message: raw || "Unexpected error while calling Gemini API.",
  };
}
