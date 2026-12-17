const SENSITIVE_KEY_PATTERN =
  /password|token|secret|authorization|cookie|apikey|api_key|service_role/i;

const MAX_REDACT_DEPTH = 6;

/**
 * Recursively redacts sensitive keys and safely serializes Error instances for structured logging.
 */
export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }
  if (depth >= MAX_REDACT_DEPTH) {
    return "[Truncated]";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = redactSensitiveData(entry, depth + 1);
      }
    }
    return sanitized;
  }
  return String(value);
}

type LogLevel = "info" | "warn" | "error";

function emitLog(
  level: LogLevel,
  event: string,
  context?: Record<string, unknown>
) {
  const safeContext = context
    ? (redactSensitiveData(context) as Record<string, unknown>)
    : {};
  const payload = {
    level,
    event,
    timestamp: new Date().toISOString(),
    ...safeContext,
  };

  if (process.env.NODE_ENV === "production") {
    const serialized = JSON.stringify(payload);
    if (level === "error") console.error(serialized);
    else if (level === "warn") console.warn(serialized);
    else console.log(serialized);
    return;
  }

  const sink = level === "error" ? console.error : level === "warn" ? console.warn : console.info;
  sink(`[lumbral:${level}] ${event}`, Object.keys(safeContext).length > 0 ? safeContext : "");
}

export const logger = {
  info(event: string, context?: Record<string, unknown>) {
    emitLog("info", event, context);
  },
  warn(event: string, context?: Record<string, unknown>) {
    emitLog("warn", event, context);
  },
  error(event: string, context?: Record<string, unknown>) {
    emitLog("error", event, context);
  },
};
