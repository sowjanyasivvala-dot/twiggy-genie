import {
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type GenerateContentConfig,
} from "@google/genai";
import { logWarn } from "@/lib/logger";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_TIMEOUT_MS = 25000;
export const DEFAULT_GEMINI_MAX_RETRIES = 2;
export const DEFAULT_GEMINI_RETRY_DEADLINE_MS = 45000;
export const DEFAULT_GEMINI_MAX_DELAY_MS = 16000;

export interface GeminiConfiguration {
  apiKey: string | null;
  model: string;
  configured: boolean;
  timeoutMs: number;
  maxRetries: number;
  retryDeadlineMs: number;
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
  const parsedDeadline = Number(env.GEMINI_RETRY_DEADLINE_MS);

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
    retryDeadlineMs:
      Number.isFinite(parsedDeadline) && parsedDeadline >= 1000
        ? Math.min(120000, Math.round(parsedDeadline))
        : DEFAULT_GEMINI_RETRY_DEADLINE_MS,
  };
}

function readHeaderValue(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== "object") return null;
  if (
    "get" in headers &&
    typeof (headers as { get?: unknown }).get === "function"
  ) {
    const val = (headers as { get: (k: string) => string | null }).get(name);
    return val ?? null;
  }
  const record = headers as Record<string, unknown>;
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === name.toLowerCase() && typeof v === "string") {
      return v;
    }
  }
  return null;
}

/**
 * Parses Retry-After header or error property into milliseconds (integer seconds
 * or HTTP-date), returning null when absent or unparseable.
 */
export function extractRetryAfterMs(
  error: unknown,
  nowMs = Date.now()
): number | null {
  if (!error || typeof error !== "object") return null;
  const obj = error as Record<string, unknown>;

  if (typeof obj.retryAfterMs === "number" && obj.retryAfterMs >= 0) {
    return Math.round(obj.retryAfterMs);
  }

  const rawHeader =
    (typeof obj.retryAfter === "string" || typeof obj.retryAfter === "number"
      ? String(obj.retryAfter)
      : null) ??
    readHeaderValue(obj.headers, "retry-after") ??
    readHeaderValue(
      (obj.response as { headers?: unknown } | undefined)?.headers,
      "retry-after"
    );

  if (rawHeader) {
    const trimmed = rawHeader.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10) * 1000;
    }
    const parsedDate = Date.parse(trimmed);
    if (!Number.isNaN(parsedDate)) {
      return Math.max(0, parsedDate - nowMs);
    }
  }

  // Fallback: inspect structured RetryInfo / retryDelay inside Google GenAI JSON error bodies
  const errorText = collectErrorTextAndCodes(error);
  const retryInfoMatch = errorText.match(
    /(?:"retrydelay"\s*:\s*"|retry\s+in\s+)(\d+(?:\.\d+)?)s/i
  );
  if (retryInfoMatch) {
    const seconds = Number.parseFloat(retryInfoMatch[1]);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }
  }

  return null;
}

function extractStatusCode(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const obj = error as Record<string, unknown>;
  for (const key of ["status", "statusCode"]) {
    if (typeof obj[key] === "number" && Number.isFinite(obj[key])) {
      return obj[key] as number;
    }
  }
  if (obj.response && typeof obj.response === "object") {
    const respStatus = (obj.response as Record<string, unknown>).status;
    if (typeof respStatus === "number" && Number.isFinite(respStatus)) {
      return respStatus;
    }
  }
  return null;
}

function collectErrorTextAndCodes(error: unknown, depth = 0): string {
  if (!error || depth > 3) return "";
  if (typeof error === "string") return error.toLowerCase();
  if (typeof error !== "object") return "";
  const obj = error as Record<string, unknown>;
  const parts = [
    typeof obj.message === "string" ? obj.message : "",
    typeof obj.code === "string" ? obj.code : "",
    typeof obj.name === "string" ? obj.name : "",
    obj.cause ? collectErrorTextAndCodes(obj.cause, depth + 1) : "",
  ];
  return parts.join(" ").toLowerCase();
}

/**
 * Determines whether a Gemini provider failure is transient and safe to retry.
 * Never retries invalid credentials, malformed requests, 400/401/403/404, or config errors.
 */
export function isTransientGeminiError(error: unknown): boolean {
  if (error instanceof GeminiTimeoutError) {
    return true;
  }
  if (error instanceof GeminiConfigError) {
    return false;
  }
  if (!(error instanceof Error)) {
    return false;
  }

  const statusCode = extractStatusCode(error);
  if (statusCode !== null) {
    if (statusCode === 408 || statusCode === 429) return true;
    if (statusCode >= 500 && statusCode <= 599) return true;
    if (statusCode >= 400 && statusCode < 500) return false;
  }

  const msg = collectErrorTextAndCodes(error);
  if (
    msg.includes("api_key_invalid") ||
    msg.includes("invalid api key") ||
    msg.includes("permission denied") ||
    msg.includes("unauthenticated") ||
    msg.includes("invalid_argument") ||
    msg.includes("not_found") ||
    msg.includes("401") ||
    msg.includes("403") ||
    msg.includes("404") ||
    msg.includes("400")
  ) {
    return false;
  }

  return (
    msg.includes("408") ||
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("resource_exhausted") ||
    msg.includes("rate limit") ||
    msg.includes("deadline exceeded") ||
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("econnreset") ||
    msg.includes("econnrefused") ||
    msg.includes("eai_again") ||
    msg.includes("etimedout") ||
    msg.includes("enotfound") ||
    msg.includes("und_err_connect_timeout") ||
    msg.includes("und_err_socket") ||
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
 * Computes exponential backoff with equal jitter, respecting Retry-After
 * headers while capping delay to remaining retry deadline.
 */
export function computeRetryDelayMs(params: {
  attempt: number;
  baseDelayMs: number;
  maxDelayMs: number;
  retryAfterMs?: number | null;
  randomFn?: () => number;
}): number {
  const rand = Math.max(0, Math.min(1, (params.randomFn ?? Math.random)()));
  const exponential = Math.min(
    params.maxDelayMs,
    params.baseDelayMs * 2 ** params.attempt
  );
  const jittered = Math.round(exponential * (0.5 + rand * 0.5));

  if (
    typeof params.retryAfterMs === "number" &&
    Number.isFinite(params.retryAfterMs) &&
    params.retryAfterMs > 0
  ) {
    return Math.min(params.maxDelayMs, Math.max(jittered, params.retryAfterMs));
  }
  return jittered;
}

/**
 * Wraps any GeminiModelClient with bounded retries, exponential backoff with jitter,
 * Retry-After compliance, request timeouts, and an overall retry deadline.
 */
export function withGeminiResilience(
  client: GeminiModelClient,
  options?: {
    timeoutMs?: number;
    maxRetries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    retryDeadlineMs?: number;
    randomFn?: () => number;
  }
): GeminiModelClient {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const maxRetries = options?.maxRetries ?? DEFAULT_GEMINI_MAX_RETRIES;
  const baseDelayMs = options?.baseDelayMs ?? 300;
  const maxDelayMs = options?.maxDelayMs ?? DEFAULT_GEMINI_MAX_DELAY_MS;
  const retryDeadlineMs =
    options?.retryDeadlineMs ?? DEFAULT_GEMINI_RETRY_DEADLINE_MS;

  return {
    model: client.model,
    async generateContent(params) {
      const deadlineAt = Date.now() + retryDeadlineMs;
      let lastError: unknown;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        const remainingForAttempt = deadlineAt - Date.now();
        if (remainingForAttempt <= 0) {
          break;
        }
        const attemptTimeoutMs = Math.min(timeoutMs, remainingForAttempt);

        try {
          return await withTimeout(
            client.generateContent(params),
            attemptTimeoutMs
          );
        } catch (error) {
          lastError = error;
          const retryAfterMs = extractRetryAfterMs(error);
          const canRetry =
            attempt < maxRetries && isTransientGeminiError(error);
          if (!canRetry) {
            throw error;
          }

          const delayMs = computeRetryDelayMs({
            attempt,
            baseDelayMs,
            maxDelayMs,
            retryAfterMs,
            randomFn: options?.randomFn,
          });
          const remainingAfterFail = deadlineAt - Date.now();
          if (delayMs >= remainingAfterFail) {
            logWarn("gemini_retry_deadline_exhausted", {
              attempt: attempt + 1,
              delayMs,
              remainingMs: remainingAfterFail,
            });
            throw error;
          }

          logWarn("gemini_transient_retry", {
            attempt: attempt + 1,
            maxRetries,
            delayMs,
            retryAfterMs,
          });

          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
      throw lastError ?? new GeminiTimeoutError(retryDeadlineMs);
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
