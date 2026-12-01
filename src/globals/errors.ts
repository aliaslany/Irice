/**
 * Domain errors.
 *
 * Every expected failure is one of these, carrying a stable `code` that maps to
 * an HTTP status and a Persian message. Modules throw them; exactly one place
 * (the route handler) turns them into responses, so no module needs to know
 * about HTTP.
 */

export const ERROR_CODES = {
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  OUT_OF_STOCK: "OUT_OF_STOCK",
  LOT_UNAVAILABLE: "LOT_UNAVAILABLE",
  RESERVATION_EXPIRED: "RESERVATION_EXPIRED",
  PAYMENT_FAILED: "PAYMENT_FAILED",
  BANK_ACCOUNT_CHANGED: "BANK_ACCOUNT_CHANGED",
  CHECKOUT_QUOTE_CHANGED: "CHECKOUT_QUOTE_CHANGED",
  PAYMENT_ALREADY_VERIFIED: "PAYMENT_ALREADY_VERIFIED",
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  RATE_LIMITED: "RATE_LIMITED",
  CONFLICT: "CONFLICT",
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

const HTTP_STATUS: Record<ErrorCode, number> = {
  NOT_FOUND: 404,
  VALIDATION: 422,
  OUT_OF_STOCK: 409,
  LOT_UNAVAILABLE: 409,
  RESERVATION_EXPIRED: 410,
  PAYMENT_FAILED: 402,
  BANK_ACCOUNT_CHANGED: 409,
  CHECKOUT_QUOTE_CHANGED: 409,
  PAYMENT_ALREADY_VERIFIED: 200,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  RATE_LIMITED: 429,
  CONFLICT: 409,
};

/** Customer-facing Persian copy. Never leak internal detail into these. */
const MESSAGE_FA: Record<ErrorCode, string> = {
  NOT_FOUND: "موردی یافت نشد.",
  VALIDATION: "اطلاعات واردشده معتبر نیست.",
  OUT_OF_STOCK: "موجودی این محصول کافی نیست.",
  LOT_UNAVAILABLE: "این محموله در حال حاضر قابل فروش نیست.",
  RESERVATION_EXPIRED: "زمان رزرو سبد خرید شما به پایان رسید. لطفاً دوباره تلاش کنید.",
  PAYMENT_FAILED: "پرداخت ناموفق بود.",
  BANK_ACCOUNT_CHANGED: "اطلاعات حساب واریز تغییر کرده یا این روش غیرفعال است. صفحه را تازه کنید؛ اگر واریز کرده‌اید، پیش از تلاش دوباره با پشتیبانی تماس بگیرید.",
  CHECKOUT_QUOTE_CHANGED: "مبلغ یا موجودی سفارش تغییر کرده است. صفحه را تازه کنید و مبلغ جدید را پیش از پرداخت بررسی کنید.",
  PAYMENT_ALREADY_VERIFIED: "این پرداخت قبلاً تأیید شده است.",
  UNAUTHENTICATED: "برای ادامه وارد حساب کاربری خود شوید.",
  FORBIDDEN: "دسترسی به این بخش مجاز نیست.",
  RATE_LIMITED: "تعداد درخواست‌ها بیش از حد مجاز است. کمی بعد تلاش کنید.",
  CONFLICT: "این عملیات با وضعیت فعلی سفارش سازگار نیست.",
};

export class DomainError extends Error {
  override readonly name = "DomainError";
  readonly code: ErrorCode;
  /** Structured detail for logs and for field-level form errors. */
  readonly detail: Record<string, unknown>;
  readonly customMessageFa?: string | undefined;

  constructor(code: ErrorCode, message?: string, detail: Record<string, unknown> = {}, customMessageFa?: string) {
    super(message ?? code);
    this.code = code;
    this.detail = detail;
    this.customMessageFa = customMessageFa;
  }

  get status(): number {
    return HTTP_STATUS[this.code];
  }

  get messageFa(): string {
    return this.customMessageFa ?? MESSAGE_FA[this.code];
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}

export interface ErrorResponseBody {
  error: { code: ErrorCode | "INTERNAL"; message: string; detail?: Record<string, unknown> };
}

/** The one mapping from thrown errors to an HTTP response shape. */
export function toErrorResponse(error: unknown): { status: number; body: ErrorResponseBody } {
  if (isDomainError(error)) {
    return {
      status: error.status,
      body: {
        error: {
          code: error.code,
          message: error.messageFa,
          ...(Object.keys(error.detail).length > 0 ? { detail: error.detail } : {}),
        },
      },
    };
  }
  return {
    status: 500,
    body: { error: { code: "INTERNAL", message: "خطای غیرمنتظره‌ای رخ داد." } },
  };
}

/** Postgres's own SQLSTATE for unique_violation. */
const PG_UNIQUE_VIOLATION = "23505";

/**
 * Whether an error thrown by a Postgres query is a unique-constraint
 * violation — the signal every "insert, or no-op if it already exists"
 * idempotency check in this codebase relies on.
 *
 * drizzle-orm wraps the real `postgres` driver error in a `DrizzleQueryError`
 * and moves the original onto `.cause`, so the SQLSTATE code is NOT on the
 * error object callers actually catch — it's one level down. Checking only
 * `error.code` (as this codebase did before this function existed) silently
 * never matches, and an "already refunded, treat as success" path becomes an
 * uncaught exception on its very first retry instead — caught by a later
 * integration test that actually exercised the duplicate-insert path twice.
 */
export function isPostgresUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  if (code === PG_UNIQUE_VIOLATION) return true;
  const cause = (error as { cause?: unknown }).cause;
  if (typeof cause === "object" && cause !== null) {
    return (cause as { code?: unknown }).code === PG_UNIQUE_VIOLATION;
  }
  return false;
}
