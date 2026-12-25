import {
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type GenerateContentConfig,
} from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_TIMEOUT_MS = 25000;
export const DEFAULT_GEMINI_MAX_RETRIES = 2;

export interface GeminiConfiguration {
  apiKey: string | null;
  model: string;
  configured: boolean;
  timeoutMs: number;
  maxRetries: number;
}

export interface GeminiGenerateParams {
  model: string;
  contents: Content[];
  config?: GenerateContentConfig;
}

export interface GeminiGenerateResult {
  text?: string;
  functionCalls?: FunctionCall[];
  candidates?: Array<{
    content?: Content;
  }>;
}

export interface GeminiModelClient {
  readonly model: string;
  generateContent(params: GeminiGenerateParams): Promise<GeminiGenerateResult>;
}

export class GeminiConfigError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 503) {
    super(message);
    this.name = "GeminiConfigError";
    this.code = code;
    this.status = status;
  }
}

export class GeminiTimeoutError extends Error {
  readonly code = "GEMINI_TIMEOUT";
  readonly status = 504;

  constructor(timeoutMs: number) {
    super(`Gemini request timed out after ${timeoutMs}ms.`);
    this.name = "GeminiTimeoutError";
  }
}

/**
 * Reads Gemini configuration from server environment variables.
 */
export function getGeminiConfiguration(
  env: Record<string, string | undefined> = process.env
): GeminiConfiguration {
  const rawKey = env.GEMINI_API_KEY?.trim();
  const rawModel = env.GEMINI_MODEL?.trim();
  const parsedTimeout = Number(env.GEMINI_TIMEOUT_MS);
  const parsedRetries = Number(env.GEMINI_MAX_RETRIES);

  return {
    apiKey: rawKey && rawKey.length > 0 ? rawKey : null,
    model: rawModel && rawModel.length > 0 ? rawModel : DEFAULT_GEMINI_MODEL,
    configured: Boolean(rawKey && rawKey.length > 0),
    timeoutMs:
      Number.isFinite(parsedTimeout) && parsedTimeout >= 1000
        ? Math.min(60000, Math.round(parsedTimeout))
        : DEFAULT_GEMINI_TIMEOUT_MS,
    maxRetries:
      Number.isInteger(parsedRetries) &&
      parsedRetries >= 0 &&
      parsedRetries <= 4
        ? parsedRetries
        : DEFAULT_GEMINI_MAX_RETRIES,
  };
}

/**
 * Determines whether a Gemini provider failure is transient and safe to retry.
 */
export function isTransientGeminiError(error: unknown): boolean {
  if (error instanceof GeminiTimeoutError) {
    return true;
  }
  if (!(error instanceof Error)) {
    return false;
  }
  const msg = error.message.toLowerCase();
  if (
    msg.includes("api_key_invalid") ||
    msg.includes("invalid api key") ||
    msg.includes("permission denied") ||
    msg.includes("401") ||
    msg.includes("403") ||
    msg.includes("400")
  ) {
    return false;
  }
  return (
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("unavailable") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("fetch failed")
  );
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new GeminiTimeoutError(timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Wraps any GeminiModelClient with bounded retries and timeout protection.
 */
export function withGeminiResilience(
  client: GeminiModelClient,
  options?: {
    timeoutMs?: number;
    maxRetries?: number;
    baseDelayMs?: number;
  }
): GeminiModelClient {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const maxRetries = options?.maxRetries ?? DEFAULT_GEMINI_MAX_RETRIES;
  const baseDelayMs = options?.baseDelayMs ?? 300;

  return {
    model: client.model,
    async generateContent(params) {
      let lastError: unknown;
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        try {
          return await withTimeout(client.generateContent(params), timeoutMs);
        } catch (error) {
          lastError = error;
          const canRetry =
            attempt < maxRetries && isTransientGeminiError(error);
          if (!canRetry) {
            throw error;
          }
          const delayMs = baseDelayMs * 2 ** attempt;
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      throw lastError;
    },
  };
}

/**
 * Creates a server-side Gemini client wrapper using the official @google/genai SDK
 * with timeout protection and bounded retries for transient errors.
 */
export function createGeminiClient(options?: {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  maxRetries?: number;
}): GeminiModelClient {
  const config = getGeminiConfiguration();
  const apiKey = options?.apiKey?.trim() || config.apiKey;
  const model = options?.model?.trim() || config.model;

  if (!apiKey) {
    throw new GeminiConfigError(
      "MISSING_GEMINI_API_KEY",
      "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to twiggy-genie/.env to enable the Gemini conversational AI agent.",
      503
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  const baseClient: GeminiModelClient = {
    model,
    async generateContent(params) {
      const response = await ai.models.generateContent({
        model: params.model,
        contents: params.contents,
        config: params.config,
      });

      return {
        text: response.text,
        functionCalls: response.functionCalls,
        candidates: response.candidates,
      };
    },
  };

  return withGeminiResilience(baseClient, {
    timeoutMs: options?.timeoutMs ?? config.timeoutMs,
    maxRetries: options?.maxRetries ?? config.maxRetries,
  });
}
