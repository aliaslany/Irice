/**
 * Environment configuration.
 *
 * Parsed once, at boot, with zod. The point is that a missing DATABASE_URL or a
 * malformed ZarinPal merchant id fails loudly on startup rather than at 3am
 * inside a checkout callback.
 */
import { randomBytes } from "node:crypto";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),

  /** ZarinPal merchant id: a 36-character UUID-shaped string. */
  ZARINPAL_MERCHANT_ID: z.string().length(36).optional(),
  ZARINPAL_SANDBOX: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  /** Explicit opt-in for simulated payments in disposable production-mode previews/CI. */
  ALLOW_FAKE_PAYMENTS: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  /** DigiPay credentials come from the merchant account, never example defaults. */
  DIGIPAY_CLIENT_ID: z.string().optional(),
  DIGIPAY_CLIENT_SECRET: z.string().optional(),
  DIGIPAY_USERNAME: z.string().optional(),
  DIGIPAY_PASSWORD: z.string().optional(),
  /** Only merchant-issued basket identifiers enable credit/BNPL basket submission. */
  DIGIPAY_SELLER_ID: z.string().optional(),
  DIGIPAY_SUPPLIER_ID: z.string().optional(),
  DIGIPAY_CATEGORY_ID: z.string().optional(),
  DIGIPAY_SANDBOX: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  /** Melipayamak credentials (primary SMS gateway for OTP and order notifications) */
  MELIPAYAMAK_USERNAME: z.string().min(1).optional(),
  MELIPAYAMAK_PASSWORD: z.string().min(1).optional(),
  MELIPAYAMAK_API_KEY: z.string().min(1).optional(),
  MELIPAYAMAK_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ORDER_PLACED_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ORDER_PAID_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ORDER_SHIPPED_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ORDER_CANCELLED_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ORDER_SUSPENDED_BODY_ID: z.string().min(1).optional(),
  MELIPAYAMAK_ENDPOINT: z
    .string()
    .url()
    .default("https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber"),
  MELIPAYAMAK_FROM_NUMBER: z.string().min(1).optional(),

  /** Kavenegar credentials (fallback SMS gateway for OTP and order notifications) */
  KAVENEGAR_API_KEY: z.string().min(1).optional(),
  KAVENEGAR_OTP_TEMPLATE: z.string().min(1).default("irice-otp"),
  KAVENEGAR_ORDER_PLACED_TEMPLATE: z.string().min(1).optional(),
  KAVENEGAR_ORDER_PAID_TEMPLATE: z.string().min(1).optional(),
  KAVENEGAR_ORDER_SHIPPED_TEMPLATE: z.string().min(1).optional(),
  KAVENEGAR_ORDER_CANCELLED_TEMPLATE: z.string().min(1).optional(),
  KAVENEGAR_ORDER_SUSPENDED_TEMPLATE: z.string().min(1).optional(),
  KAVENEGAR_SENDER: z.string().min(1).optional(),

  SUPPORT_PHONE_PRIMARY: z.string().default("09917540350"),
  SUPPORT_PHONE_SECONDARY: z.string().default("09922434338"),

  /** Free shipping threshold in RIAL. Never store Toman in config either. */
  FREE_SHIPPING_THRESHOLD_RIAL: z.coerce.number().int().nonnegative().default(0),

  /** Session-cookie signing key. Required in production; see the refine below. */
  SESSION_SECRET: z.string().min(32).optional(),

  /** Used to build absolute callback/redirect URLs for the payment gateway. */
  SITE_URL: z.string().url().default("http://localhost:3000"),

  /**
   * Exposes GET /api/dev/last-otp and makes ConsoleSmsSender retain codes in
   * memory for it to read. Deliberately NOT gated by NODE_ENV: `next start`
   * always runs with NODE_ENV=production regardless of environment, which is
   * exactly the build CI and staging need to log in through without a real
   * SMS provider. Must be left unset (false) on anything a real customer can
   * reach — it lets whoever can read the response log in as any phone number.
   */
  ALLOW_DEV_OTP_PEEK: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  /**
   * The whole admin surface (approving a return, uploading a lab
   * certificate) is gated behind this one shared token, not real per-person
   * accounts or roles — see modules/admin/auth.ts. Required with no
   * fallback, unlike SESSION_SECRET: an auto-generated customer session
   * secret only costs a forced re-login on restart, but an auto-generated
   * admin credential nobody can read is either a lock nobody can open or,
   * worse, a predictable one if the "random" source is ever weak. Set a
   * real value in `.env`, even in dev.
   */
  ADMIN_TOKEN: z.string().min(16),

  /**
   * eNamad ("نماد اعتماد الکترونیکی") is Iran's government e-commerce trust
   * seal. Optional overrides for the issued registration embedded in
   * components/EnamadBadge.tsx. Replace both together with a real id/code
   * pair from the eNamad dashboard; never use placeholder credentials.
   */
  ENAMAD_ID: z.string().min(1).optional(),
  ENAMAD_CODE: z.string().min(1).optional(),

  /** Organizational corporate email (@azdast.ir) configuration for admin mailboxes & IMAP/SMTP bridge. */
  MAIL_DOMAIN: z.string().min(1).default("azdast.ir"),
  MAIL_PUBLIC_HOST: z.string().min(1).default("mail.azdast.ir"),
  MAIL_IMAP_HOST: z.string().min(1).default("127.0.0.1"),
  MAIL_IMAP_PORT: z.coerce.number().int().min(1).max(65535).default(993),
  MAIL_IMAP_SECURE: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  MAIL_SMTP_HOST: z.string().min(1).default("127.0.0.1"),
  MAIL_SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  MAIL_SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  MAIL_INBOUND_SECRET: z.string().min(16).optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Parse and cache the environment. Throws with every failing key listed. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  if (cached) return cached;
  const result = envSchema
    .superRefine((env, ctx) => {
      // A missing secret in dev/test gets a per-process random one below —
      // convenient locally, but a session cookie signed with a secret that
      // changes on every restart would silently log every real customer out.
      // Production must set it explicitly.
      if (env.NODE_ENV === "production" && !env.SESSION_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["SESSION_SECRET"],
          message: "SESSION_SECRET is required in production",
        });
      }
    })
    .safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = result.data;
  if (!cached.SESSION_SECRET) {
    cached = { ...cached, SESSION_SECRET: randomBytes(32).toString("hex") };
  }
  return cached;
}

/** Test-only: drop the memoised env so a case can supply its own. */
export function resetEnvCache(): void {
  cached = undefined;
}

export const SUPPORT_PHONE_PRIMARY = "09917540350";
export const SUPPORT_PHONE_SECONDARY = "09922434338";

export const envConfig = {
  get SUPPORT_PHONE_PRIMARY() {
    return process.env.SUPPORT_PHONE_PRIMARY?.trim() || SUPPORT_PHONE_PRIMARY;
  },
  get SUPPORT_PHONE_SECONDARY() {
    return process.env.SUPPORT_PHONE_SECONDARY?.trim() || SUPPORT_PHONE_SECONDARY;
  },
  SITE_NAME_FA: "از دست",
  SITE_TAGLINE_FA: "خرید مستقیم برنج اصیل ایرانی از دست شالیکار با شناسنامه رهگیری محموله",
} as const;

