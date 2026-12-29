/* ==========================================================================
   RESULT & ERROR SEMANTICS

   Every service function returns the same shape, and every route handler
   serialises it the same way, so the UI never has to guess how a failure
   arrived.

     ok(data)            -> { ok: true,  data }
     fail(code, message) -> { ok: false, error: { code, message, fields? } }

   Services throw `AppError` for expected failures (validation, permission,
   conflict). Unexpected throws are caught at the boundary, logged, and
   reported as INTERNAL without leaking internals to the client.
   ========================================================================== */

/** Stable error codes. The UI may branch on these; it must never parse messages. */
export const ErrorCode = {
  VALIDATION: "VALIDATION",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  /* A possible duplicate resident needs a staff decision. */
  DUPLICATE_REVIEW: "DUPLICATE_REVIEW",
  /* A domain invariant was violated, e.g. assigning an occupied bed. */
  RULE_VIOLATION: "RULE_VIOLATION",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL: "INTERNAL",
};

const STATUS_BY_CODE = {
  [ErrorCode.VALIDATION]: 422,
  [ErrorCode.UNAUTHENTICATED]: 401,
  [ErrorCode.FORBIDDEN]: 403,
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.CONFLICT]: 409,
  [ErrorCode.DUPLICATE_REVIEW]: 409,
  [ErrorCode.RULE_VIOLATION]: 409,
  [ErrorCode.RATE_LIMITED]: 429,
  [ErrorCode.INTERNAL]: 500,
};

export class AppError extends Error {
  /**
   * @param {string} code    one of ErrorCode
   * @param {string} message operator-facing, safe to display
   * @param {object} [options]
   * @param {Record<string,string[]>} [options.fields] per-field validation messages
   * @param {unknown} [options.cause]                  original error, logged not sent
   */
  constructor(code, message, { fields, cause } = {}) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.fields = fields;
    if (cause !== undefined) this.cause = cause;
  }

  get status() {
    return STATUS_BY_CODE[this.code] ?? 500;
  }
}

/* Convenience constructors, so call sites read as prose. */
export const invalid = (message, fields) => new AppError(ErrorCode.VALIDATION, message, { fields });
export const unauthenticated = (message = "Sign in to continue.") => new AppError(ErrorCode.UNAUTHENTICATED, message);
export const forbidden = (message = "You do not have permission to do that.") => new AppError(ErrorCode.FORBIDDEN, message);
export const notFound = (what = "Record") => new AppError(ErrorCode.NOT_FOUND, `${what} not found.`);
export const conflict = (message) => new AppError(ErrorCode.CONFLICT, message);
export const ruleViolation = (message) => new AppError(ErrorCode.RULE_VIOLATION, message);

export function ok(data = null, meta) {
  return meta ? { ok: true, data, meta } : { ok: true, data };
}

export function fail(code, message, fields) {
  const error = { code, message, requestId: crypto.randomUUID() };
  if (fields) error.fields = fields;
  return { ok: false, error };
}

/** Flattens a ZodError into `{ field: [messages] }`. */
export function fieldsFromZod(zodError) {
  const fields = {};
  for (const issue of zodError.issues ?? []) {
    const key = issue.path.length ? issue.path.join(".") : "_";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}

/**
 * Normalises anything thrown into a `fail(...)` envelope.
 * Unexpected errors are logged server-side and reported without detail.
 */
export function toFailure(error) {
  if (error instanceof AppError) {
    return { body: fail(error.code, error.message, error.fields), status: error.status };
  }

  /* Zod throws its own error type; treat it as a validation failure. */
  if (error?.name === "ZodError" && Array.isArray(error.issues)) {
    return {
      body: fail(ErrorCode.VALIDATION, "Please correct the highlighted fields.", fieldsFromZod(error)),
      status: 422,
    };
  }

  /* A ladder that does not add up is a domain condition, not a crash. Surfacing
     it as 500 would hide a message the operator can act on. */
  if (error?.name === "ReconciliationError") {
    return { body: fail(ErrorCode.RULE_VIOLATION, error.message), status: 409 };
  }

  const mapped = mapDatabaseError(error);
  if (mapped) return mapped;

  console.error("[unhandled]", error?.name);
  return { body: fail(ErrorCode.INTERNAL, "Something went wrong. Please try again."), status: 500 };
}

/* PostgreSQL surfaces our database guardrails as driver errors. Translating them
   here means a race that loses to the partial unique index reads as a clear
   domain message rather than a 500. */
function mapDatabaseError(error) {
  const code = error?.code;
  if (!code || typeof code !== "string" || !/^[A-Z0-9]{5}$/.test(code)) return null;

  if (code === "23P01" && error.constraint?.startsWith("BedAssignment_")) {
    return { body: fail("BED_CONFLICT", "That bed or stay has an overlapping assignment."), status: 409 };
  }
  if (code === "23505") {
    const target = String(error?.constraint ?? "");
    if (target.includes("one_active_per_bed")) {
      return {
        body: fail(ErrorCode.RULE_VIOLATION, "That bed was just taken by someone else. Pick another bed."),
        status: 409,
      };
    }
    if (target.includes("Stay_one_open_per_resident")) {
      return {
        body: fail(ErrorCode.RULE_VIOLATION, "This resident already has an open stay. Check them out first."),
        status: 409,
      };
    }
    return { body: fail(ErrorCode.CONFLICT, "That value is already in use."), status: 409 };
  }

  if (code === "23503") {
    return { body: fail(ErrorCode.CONFLICT, "A linked record is missing or still in use."), status: 409 };
  }
  if (code === "P0002") {
    return { body: fail(ErrorCode.NOT_FOUND, "That record no longer exists."), status: 404 };
  }

  console.error("[postgres]", code);
  return { body: fail(ErrorCode.INTERNAL, "Database error. Please try again."), status: 500 };
}
