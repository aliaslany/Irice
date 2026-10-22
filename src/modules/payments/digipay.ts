/**
 * DigiPay payment gateway adapter.
 *
 * Implements DigiPay's official UPG / IPG contract:
 * 1. OAuth2 token acquisition (/digipay/api/oauth/token) using Basic auth with
 *    clientId and clientSecret, with username & password grant.
 * 2. Ticket generation (/digipay/api/tickets/business?type=11) supporting
 *    BNPL 4-installment credit, wallet, and IPG.
 * 3. Server-to-server verification (/digipay/api/purchases/verify).
 */
import type { Rial } from "../../globals/money";
import type { PaymentProvider, PaymentRequestInput, PaymentRequestResult, PaymentVerifyResult } from "./provider";

const LIVE_BASE = "https://api.mydigipay.com";
const SANDBOX_BASE = "https://uat.mydigipay.info";
const DIGIPAY_VERSION = "2022-02-02";

export interface DigipayConfig {
  clientId: string;
  clientSecret: string;
  username?: string | undefined;
  password?: string | undefined;
  sandbox?: boolean | undefined;
  type?: string | undefined; // Defaults to "11" (installment & wallet & ipg)
}

interface DigipayTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
  result?: {
    status: number;
    message?: string;
  };
  error?: string;
}

interface DigipayTicketResponse {
  redirectUrl?: string;
  ticket?: string;
  result?: {
    status: number;
    message?: string;
  };
}

interface DigipayVerifyResponse {
  trackingCode?: string;
  result?: {
    status: number;
    message?: string;
  };
}

function standardizeMobile(mobile?: string): string | undefined {
  if (!mobile) return undefined;
  const digits = mobile.replace(/\D/g, "");
  if (digits.startsWith("0098")) return "0" + digits.slice(4);
  if (digits.startsWith("98")) return "0" + digits.slice(2);
  if (digits.startsWith("9") && digits.length === 10) return "0" + digits;
  if (digits.startsWith("09") && digits.length === 11) return digits;
  return digits || undefined;
}

export class DigipayProvider implements PaymentProvider {
  readonly name = "digipay" as const;

  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly username?: string | undefined;
  private readonly password?: string | undefined;
  private readonly sandbox: boolean;
  private readonly type: string;

  private cachedAccessToken: string | null = null;
  private cachedRefreshToken: string | null = null;
  private tokenExpiresAt: number = 0;

  constructor(config: DigipayConfig) {
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.username = config.username;
    this.password = config.password;
    this.sandbox = Boolean(config.sandbox);
    this.type = config.type ?? "11";
  }

  private get base(): string {
    return this.sandbox ? SANDBOX_BASE : LIVE_BASE;
  }

  /**
   * Acquires or reuses a valid OAuth2 bearer token from DigiPay.
   */
  async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.cachedAccessToken && this.tokenExpiresAt > now + 60_000) {
      return this.cachedAccessToken;
    }

    const basicAuth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64");

    const bodyParams = new URLSearchParams();
    if (this.cachedRefreshToken) {
      bodyParams.set("grant_type", "refresh_token");
      bodyParams.set("refresh_token", this.cachedRefreshToken);
    } else {
      bodyParams.set("grant_type", "password");
      bodyParams.set("username", this.username ?? "");
      bodyParams.set("password", this.password ?? "");
    }

    const response = await fetch(`${this.base}/digipay/api/oauth/token`, {
      method: "POST",
      headers: {
        "Authorization": `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded; charset=utf-8",
        "Agent": "WEB",
        "Digipay-Version": DIGIPAY_VERSION,
      },
      body: bodyParams.toString(),
    });

    const body = (await response.json()) as DigipayTokenResponse;
    if (!response.ok || !body.access_token) {
      const errMsg = body.result?.message || body.error || `خطا در احراز هویت درگاه دیجی‌پی (کد ${response.status})`;
      throw new Error(`DigiPay auth failed: ${errMsg}`);
    }

    this.cachedAccessToken = body.access_token;
    if (body.refresh_token) {
      this.cachedRefreshToken = body.refresh_token;
    }
    const expiresInSec = typeof body.expires_in === "number" ? body.expires_in : 3600;
    this.tokenExpiresAt = now + expiresInSec * 1000;

    return this.cachedAccessToken;
  }

  async requestPayment(input: PaymentRequestInput): Promise<PaymentRequestResult> {
    const token = await this.getAccessToken();
    const cellNumber = standardizeMobile(input.mobile);
    const providerId = input.orderId || input.orderNumber || `dp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const basketItems = [
      {
        sellerId: 1,
        supplierId: 1,
        productCode: input.orderNumber || "rice-order",
        brand: "برنج اصیل از دست",
        productType: 1,
        count: 1,
        categoryId: "1",
      },
    ];

    const response = await fetch(`${this.base}/digipay/api/tickets/business?type=${this.type}`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        "Agent": "WEB",
        "Digipay-Version": DIGIPAY_VERSION,
      },
      body: JSON.stringify({
        amount: Number(input.amountRial), // DigiPay uses IRR (Rial)
        cellNumber,
        providerId,
        callbackUrl: input.callbackUrl,
        basketDetailsDto: {
          basketId: providerId,
          items: basketItems,
        },
      }),
    });

    const body = (await response.json()) as DigipayTicketResponse;
    if (!response.ok || body.result?.status !== 0 || !body.redirectUrl) {
      const errMsg = body.result?.message || `DigiPay ticket creation failed: ${JSON.stringify(body)}`;
      throw new Error(`DigiPay payment request failed: ${errMsg}`);
    }

    return {
      authority: body.ticket || providerId,
      redirectUrl: body.redirectUrl,
    };
  }

  async verifyPayment(
    authority: string,
    _amountRial: Rial,
    extra?: { trackingCode?: string | undefined; providerId?: string | undefined; type?: string | undefined },
  ): Promise<PaymentVerifyResult> {
    const token = await this.getAccessToken();
    const trackingCode = extra?.trackingCode || authority;
    const providerId = extra?.providerId || authority;
    const type = extra?.type ?? "0";

    const response = await fetch(`${this.base}/digipay/api/purchases/verify?type=${type}`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
        "Agent": "WEB",
        "Digipay-Version": DIGIPAY_VERSION,
      },
      body: JSON.stringify({
        trackingCode,
        providerId,
      }),
    });

    const body = (await response.json()) as DigipayVerifyResponse;
    if (response.ok && body.result?.status === 0) {
      return {
        success: true,
        refId: body.trackingCode || trackingCode,
      };
    }

    return {
      success: false,
      failureReason: body.result?.message || `تراکنش توسط دیجی‌پی تایید نشد (کد ${body.result?.status ?? response.status})`,
    };
  }
}
