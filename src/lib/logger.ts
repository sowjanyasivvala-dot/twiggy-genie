export type LogLevel = "info" | "warn" | "error";

const CREDENTIAL_PATTERNS: RegExp[] = [
  /([a-z]+:\/\/[^:\s]+:)[^@\s]+(@)/gi,
  /\b(AIza[0-9A-Za-z_-]{20,})\b/g,
  /\b(AQ\.[0-9A-Za-z_-]{20,})\b/g,
  /\b(sk-[0-9A-Za-z_-]{16,})\b/g,
  /(gemini_api_key|database_url|direct_url|service_role_key)\s*=\s*[^\s,;]+/gi,
];

/**
 * Strips database passwords and API keys from log messages.
 */
export function redactLogText(text: string): string {
  let clean = text;
  clean = clean.replace(CREDENTIAL_PATTERNS[0], "$1***$2");
  clean = clean.replace(CREDENTIAL_PATTERNS[1], "[REDACTED_KEY]");
  clean = clean.replace(CREDENTIAL_PATTERNS[2], "[REDACTED_KEY]");
  clean = clean.replace(CREDENTIAL_PATTERNS[3], "[REDACTED_KEY]");
  clean = clean.replace(CREDENTIAL_PATTERNS[4], "$1=[REDACTED]");
  return clean;
}

function emitLog(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const safeMeta = meta
    ? Object.fromEntries(
        Object.entries(meta).map(([key, value]) => [
          key,
          typeof value === "string" ? redactLogText(value) : value,
        ])
      )
    : undefined;

  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(safeMeta ? { meta: safeMeta } : {}),
  });

  if (level === "error") {
    console.error(entry);
  } else if (level === "warn") {
    console.warn(entry);
  } else {
    console.info(entry);
  }
}

export function logInfo(event: string, meta?: Record<string, unknown>): void {
  emitLog("info", event, meta);
}

export function logWarn(event: string, meta?: Record<string, unknown>): void {
  emitLog("warn", event, meta);
}

export function logError(
  event: string,
  error: unknown,
  meta?: Record<string, unknown>
): void {
  const errorMessage =
    error instanceof Error ? redactLogText(error.message) : redactLogText(String(error));
  emitLog("error", event, { ...meta, error: errorMessage });
}
