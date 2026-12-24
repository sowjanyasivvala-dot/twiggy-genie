import { NextResponse } from "next/server";
import type { z } from "zod";
import { SessionIdSchema } from "@/schemas/commerce";

const DEFAULT_CART_SESSION = "default";
const SESSION_COOKIE_NAME = "twiggy_cart_session";

export class CommerceServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly extra?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = "CommerceServiceError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

/**
 * Formats Zod validation failures into a consistent 400 response.
 */
export function validationErrorResponse(
  message: string,
  issues: z.ZodIssue[]
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      details: issues.map((issue) => ({
        path: issue.path.join(".") || "request",
        message: issue.message,
      })),
    },
    { status: 400 }
  );
}

/**
 * Parses a JSON request body or throws a 400 CommerceServiceError.
 */
export async function parseJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new CommerceServiceError(
      400,
      "INVALID_JSON",
      "Invalid JSON request body."
    );
  }
}

/**
 * Parses an optional JSON object body, returning {} when the body is empty.
 */
export async function parseOptionalJsonObject(
  request: Request
): Promise<Record<string, unknown>> {
  const rawText = await request.text();
  if (rawText.trim().length === 0) {
    return {};
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch {
    throw new CommerceServiceError(
      400,
      "INVALID_JSON",
      "Invalid JSON request body."
    );
  }

  if (
    typeof parsedJson !== "object" ||
    parsedJson === null ||
    Array.isArray(parsedJson)
  ) {
    throw new CommerceServiceError(
      400,
      "INVALID_JSON",
      "Request body must be a JSON object."
    );
  }

  return parsedJson as Record<string, unknown>;
}

function readCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) {
      return decodeURIComponent(rest.join("="));
    }
  }
  return null;
}

/**
 * Resolves and validates the cart session identifier from body, query, headers,
 * or cookie, falling back to a default session for stateless API consumers.
 */
export function resolveSessionId(
  request: Request,
  bodySessionId?: string
): string {
  const url = new URL(request.url);
  const querySession =
    url.searchParams.get("sessionId") ?? url.searchParams.get("cartId");
  const headerSession =
    request.headers.get("x-session-id") ??
    request.headers.get("x-cart-session");
  const cookieSession = readCookieValue(
    request.headers.get("cookie"),
    SESSION_COOKIE_NAME
  );

  const candidate =
    bodySessionId ?? querySession ?? headerSession ?? cookieSession;

  if (candidate === null || candidate === undefined || candidate === "") {
    return DEFAULT_CART_SESSION;
  }

  const parsed = SessionIdSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new CommerceServiceError(
      400,
      "INVALID_SESSION_ID",
      parsed.error.issues[0]?.message ?? "Invalid session ID."
    );
  }

  return parsed.data;
}

/**
 * Converts known service errors and unexpected DB errors into safe HTTP responses
 * without leaking connection strings or credentials.
 */
export function handleCommerceError(
  error: unknown,
  context: string
): NextResponse {
  if (error instanceof CommerceServiceError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        ...(error.extra ?? {}),
      },
      { status: error.status }
    );
  }

  const safeMessage =
    error instanceof Error
      ? error.message.replace(/:\/\/[^@]+@/g, "://***@")
      : "Unknown error";
  console.error(`${context} error:`, safeMessage);

  return NextResponse.json(
    {
      error: "Service temporarily unavailable. Please try again shortly.",
    },
    { status: 500 }
  );
}
