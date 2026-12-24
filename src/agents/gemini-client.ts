import {
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type GenerateContentConfig,
} from "@google/genai";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export interface GeminiConfiguration {
  apiKey: string | null;
  model: string;
  configured: boolean;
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

/**
 * Reads Gemini configuration from server environment variables.
 */
export function getGeminiConfiguration(
  env: Record<string, string | undefined> = process.env
): GeminiConfiguration {
  const rawKey = env.GEMINI_API_KEY?.trim();
  const rawModel = env.GEMINI_MODEL?.trim();

  return {
    apiKey: rawKey && rawKey.length > 0 ? rawKey : null,
    model: rawModel && rawModel.length > 0 ? rawModel : DEFAULT_GEMINI_MODEL,
    configured: Boolean(rawKey && rawKey.length > 0),
  };
}

/**
 * Creates a server-side Gemini client wrapper using the official @google/genai SDK.
 */
export function createGeminiClient(options?: {
  apiKey?: string;
  model?: string;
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

  return {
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
}
