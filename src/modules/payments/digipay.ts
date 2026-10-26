/** DigiPay UPG contract: https://www.mydigipay.com/developers/docs/upg/ */
import { randomUUID } from "node:crypto";
import { DomainError } from "../../globals/errors";
import type { Rial } from "../../globals/money";
import type { PaymentProvider, PaymentRequestInput, PaymentRequestResult, PaymentVerifyResult } from "./provider";

const LIVE_BASE = "https://api.mydigipay.com";
const SANDBOX_BASE = "https://uat.mydigipay.info";
const DIGIPAY_VERSION = "2022-02-02";
const PAYMENT_TYPES = new Set(["0", "11", "5", "13", "24"]);

export interface DigipayConfig {
  clientId: string;
  clientSecret: string;
  username?: string | undefined;
  password?: string | undefined;
  sandbox?: boolean | undefined;
  timeoutMs?: number | undefined;
  /** Merchant-issued identifiers; omit basket details for IPG/wallet-only UPG. */
  basket?: { sellerId: string; supplierId: string; categoryId: string; brand?: string | undefined } | undefined;
}

export type DigipayErrorCode = "CONFIGURATION_MISSING" | "INVALID_REQUEST" | "AUTHENTICATION_FAILED"
  | "REQUEST_FAILED" | "INVALID_RESPONSE" | "TIMEOUT" | "VERIFICATION_MISMATCH";
type Stage = "configuration" | "authentication" | "ticket" | "verification";

/** Only curated diagnostics cross this boundary, never raw bodies or credentials. */
export class DigipayError extends DomainError {
  constructor(readonly reason: DigipayErrorCode, readonly stage: Stage, readonly httpStatus?: number, readonly providerStatus?: number) {
    super("PAYMENT_FAILED", `DigiPay ${stage}: ${reason}`, {
      gateway: "digipay", reason, stage,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      ...(providerStatus !== undefined ? { providerStatus } : {}),
    });
  }
  override get messageFa(): string {
    if (this.reason === "CONFIGURATION_MISSING") return "پرداخت دیجی‌پی هنوز برای فروشگاه فعال نشده است. لطفاً روش پرداخت دیگری انتخاب کنید.";
    if (this.reason === "TIMEOUT") return "پاسخ دیجی‌پی به‌موقع دریافت نشد. لطفاً دوباره تلاش کنید یا روش دیگری انتخاب کنید.";
    if (this.stage === "authentication") return "اتصال فروشگاه به دیجی‌پی برقرار نشد. لطفاً روش پرداخت دیگری انتخاب کنید.";
    if (this.reason === "INVALID_REQUEST") return "اطلاعات لازم برای پرداخت دیجی‌پی کامل نیست. لطفاً اطلاعات سفارش را بررسی کنید.";
    return "دیجی‌پی امکان انجام این پرداخت را تأیید نکرد. لطفاً دوباره تلاش کنید یا روش پرداخت دیگری انتخاب کنید.";
  }
}

type JsonObject = Record<string, unknown>;
function object(value: unknown): JsonObject | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonObject : undefined;
}
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function responseStatus(body: JsonObject): number | undefined {
  const status = object(body.result)?.status;
  return typeof status === "number" && Number.isInteger(status) ? status : undefined;
}
function positiveInteger(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
}
function standardizeMobile(mobile?: string): string | undefined {
  if (!mobile) return undefined;
  let digits = mobile.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/\D/g, "");
  if (digits.startsWith("0098")) digits = "0" + digits.slice(4);
  else if (digits.startsWith("98")) digits = "0" + digits.slice(2);
  else if (digits.length === 10 && digits.startsWith("9")) digits = "0" + digits;
  return /^09\d{9}$/.test(digits) ? digits : undefined;
}

export class DigipayProvider implements PaymentProvider {
  readonly name = "digipay" as const;
  private readonly base: string;
  private readonly timeoutMs: number;
  private cachedAccessToken: string | undefined;
  private cachedRefreshToken: string | undefined;
  private tokenExpiresAt = 0;
  private tokenRequest: Promise<string> | undefined;

  constructor(private readonly config: DigipayConfig) {
    if (![config.clientId, config.clientSecret, config.username, config.password].every((value) => typeof value === "string" && value.trim())) {
      throw new DigipayError("CONFIGURATION_MISSING", "configuration");
    }
    this.base = config.sandbox ? SANDBOX_BASE : LIVE_BASE;
    this.timeoutMs = config.timeoutMs ?? 15_000;
    if (!Number.isSafeInteger(this.timeoutMs) || this.timeoutMs <= 0) throw new DigipayError("INVALID_REQUEST", "configuration");
    if (config.basket && ![config.basket.sellerId, config.basket.supplierId, config.basket.categoryId].every((value) => value.trim())) {
      throw new DigipayError("CONFIGURATION_MISSING", "configuration");
    }
  }

  private async post(path: string, init: RequestInit, stage: Stage): Promise<JsonObject> {
    let response: Response;
    try {
      response = await fetch(`${this.base}/digipay/api/${path}`, {
        ...init, method: "POST", redirect: "error", signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const name = error instanceof Error ? error.name : "";
      throw new DigipayError(name === "AbortError" || name === "TimeoutError" ? "TIMEOUT" : "REQUEST_FAILED", stage);
    }
    let body: JsonObject | undefined;
    try { body = object(await response.json()); } catch { /* sanitized protocol error below */ }
    if (!response.ok) {
      throw new DigipayError(response.status === 401 || response.status === 403 ? "AUTHENTICATION_FAILED" : "REQUEST_FAILED", stage, response.status, body ? responseStatus(body) : undefined);
    }
    if (!body) throw new DigipayError("INVALID_RESPONSE", stage, response.status);
    return body;
  }

  private async authenticate(useRefresh: boolean): Promise<string> {
    const body = new FormData();
    body.set("grant_type", useRefresh ? "refresh_token" : "password");
    if (useRefresh) body.set("refresh_token", this.cachedRefreshToken!);
    else { body.set("username", this.config.username!); body.set("password", this.config.password!); }
    let result: JsonObject;
    try {
      result = await this.post("oauth/token", {
        headers: { Authorization: `Basic ${Buffer.from(`${this.config.clientId}:${this.config.clientSecret}`).toString("base64")}` }, body,
      }, "authentication");
    } catch (error) {
      if (useRefresh && error instanceof DigipayError && (error.httpStatus === 400 || error.httpStatus === 401)) {
        this.cachedRefreshToken = undefined;
        return this.authenticate(false);
      }
      throw error;
    }
    const accessToken = text(result.access_token);
    const expiresIn = positiveInteger(result.expires_in);
    if (!accessToken || !expiresIn) throw new DigipayError("INVALID_RESPONSE", "authentication");
    this.cachedAccessToken = accessToken;
    this.cachedRefreshToken = text(result.refresh_token);
    this.tokenExpiresAt = Date.now() + expiresIn * 1000 - Math.min(60_000, expiresIn * 100);
    return accessToken;
  }

  async getAccessToken(): Promise<string> {
    if (this.cachedAccessToken && this.tokenExpiresAt > Date.now()) return this.cachedAccessToken;
    if (!this.tokenRequest) this.tokenRequest = this.authenticate(Boolean(this.cachedRefreshToken)).finally(() => { this.tokenRequest = undefined; });
    return this.tokenRequest;
  }

  private async authorizedPost(path: string, payload: JsonObject, stage: Stage): Promise<JsonObject> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await this.getAccessToken();
      try {
        return await this.post(path, {
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8", Agent: "WEB", "Digipay-Version": DIGIPAY_VERSION },
          body: JSON.stringify(payload),
        }, stage);
      } catch (error) {
        if (attempt === 0 && error instanceof DigipayError && error.httpStatus === 401) {
          this.cachedAccessToken = undefined; this.tokenExpiresAt = 0; continue;
        }
        throw error;
      }
    }
    throw new DigipayError("AUTHENTICATION_FAILED", stage);
  }

  async requestPayment(input: PaymentRequestInput): Promise<PaymentRequestResult> {
    const mobile = standardizeMobile(input.mobile);
    let callback: URL;
    try { callback = new URL(input.callbackUrl); } catch { throw new DigipayError("INVALID_REQUEST", "ticket"); }
    if (!mobile || !positiveInteger(input.amountRial) || !["https:", "http:"].includes(callback.protocol)) throw new DigipayError("INVALID_REQUEST", "ticket");
    // Persist this unique attempt reference as authority, not the unrelated ticket.
    const providerId = `dp_${input.paymentAttemptId ?? randomUUID()}`;
    const payload: JsonObject = { amount: input.amountRial, cellNumber: mobile, providerId, callbackUrl: callback.toString() };
    if (this.config.basket) payload.basketDetailsDto = {
      basketId: providerId,
      items: [{ sellerId: this.config.basket.sellerId, supplierId: this.config.basket.supplierId,
        categoryId: this.config.basket.categoryId, productCode: input.orderNumber ?? input.orderId ?? providerId,
        brand: this.config.basket.brand ?? "از دست", productType: 2, count: 1 }],
    };
    const body = await this.authorizedPost("tickets/business?type=11", payload, "ticket");
    if (responseStatus(body) !== 0) throw new DigipayError("REQUEST_FAILED", "ticket", undefined, responseStatus(body));
    if (!text(body.ticket) || !text(body.redirectUrl)) throw new DigipayError("INVALID_RESPONSE", "ticket");
    let redirectUrl: URL;
    try { redirectUrl = new URL(text(body.redirectUrl)!); } catch { throw new DigipayError("INVALID_RESPONSE", "ticket"); }
    const trustedHost = redirectUrl.hostname === "mydigipay.com" || redirectUrl.hostname.endsWith(".mydigipay.com")
      || (this.config.sandbox && (redirectUrl.hostname === "mydigipay.info" || redirectUrl.hostname.endsWith(".mydigipay.info")));
    if (redirectUrl.protocol !== "https:" || redirectUrl.username || redirectUrl.password || !trustedHost) throw new DigipayError("INVALID_RESPONSE", "ticket");
    return { authority: providerId, redirectUrl: redirectUrl.toString() };
  }

  async verifyPayment(authority: string, amountRial: Rial, extra?: { trackingCode?: string | undefined; providerId?: string | undefined; type?: string | undefined }): Promise<PaymentVerifyResult> {
    const trackingCode = text(extra?.trackingCode), providerId = text(extra?.providerId), type = text(extra?.type);
    if (!trackingCode || !providerId || providerId !== authority || !type || !PAYMENT_TYPES.has(type) || !positiveInteger(amountRial)) throw new DigipayError("INVALID_REQUEST", "verification");
    const body = await this.authorizedPost(`purchases/verify?type=${type}`, { trackingCode, providerId }, "verification");
    if (responseStatus(body) !== 0) return { success: false, failureReason: "تراکنش توسط دیجی‌پی تأیید نشد." };
    if (text(body.providerId) !== providerId || text(body.trackingCode) !== trackingCode || positiveInteger(body.amount) !== amountRial) throw new DigipayError("VERIFICATION_MISMATCH", "verification");
    return { success: true, refId: trackingCode };
  }
}
