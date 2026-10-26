import { afterEach, describe, expect, it, vi } from "vitest";
import { rial } from "../../globals/money";
import { DigipayError, DigipayProvider } from "./digipay";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const merchant = { clientId: "merchant-client", clientSecret: "merchant-secret", username: "merchant-user", password: "merchant-password" };
const input = { amountRial: rial(5_000_000), description: "برنج", mobile: "09123456789", callbackUrl: "https://azdast.ir/pay/callback" };
const tokenResponse = () => jsonResponse({ access_token: "access-token", refresh_token: "refresh-token", expires_in: 3600 });
const ticketResponse = () => jsonResponse({ result: { status: 0 }, ticket: "v2:ticket", redirectUrl: "https://api.mydigipay.com/web-pay/tgs/v2:ticket" });

describe("DigiPay failure and correlation boundaries", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("refuses incomplete merchant credentials without sending a request", () => {
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    expect(() => new DigipayProvider({ ...merchant, username: "" })).toThrow(DigipayError);
    expect(outbound).not.toHaveBeenCalled();
  });

  it("shares an in-flight OAuth login across simultaneous ticket requests", async () => {
    const outbound = vi.fn().mockResolvedValue(tokenResponse());
    vi.stubGlobal("fetch", outbound);
    const provider = new DigipayProvider(merchant);
    expect(await Promise.all([provider.getAccessToken(), provider.getAccessToken(), provider.getAccessToken()]))
      .toEqual(["access-token", "access-token", "access-token"]);
    expect(outbound).toHaveBeenCalledTimes(1);
  });

  it("falls back to password login once when an expired refresh token is rejected", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-26T00:00:00Z"));
    const outbound = vi.fn().mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse({ error: "invalid_grant" }, 400))
      .mockResolvedValueOnce(jsonResponse({ access_token: "fresh-token", expires_in: 3600 }));
    vi.stubGlobal("fetch", outbound);
    const provider = new DigipayProvider(merchant);
    await provider.getAccessToken();
    vi.setSystemTime(new Date("2026-10-26T01:01:00Z"));
    expect(await provider.getAccessToken()).toBe("fresh-token");
    const refresh = outbound.mock.calls[1]![1].body as FormData;
    expect(refresh.get("grant_type")).toBe("refresh_token");
    expect(refresh.get("refresh_token")).toBe("refresh-token");
    expect((outbound.mock.calls[2]![1].body as FormData).get("grant_type")).toBe("password");
  });

  it("reports non-JSON authentication responses without exposing their content", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("merchant-secret echoed by proxy", { status: 200 })));
    const error = await new DigipayProvider(merchant).getAccessToken().catch((failure: unknown) => failure);
    expect(error).toMatchObject({ reason: "INVALID_RESPONSE", stage: "authentication" });
    expect(String(error)).not.toContain("merchant-secret");
    expect(JSON.stringify(error)).not.toContain("echoed by proxy");
  });

  it("bounds the wait and preserves a useful sanitized timeout reason", async () => {
    const outbound = vi.fn().mockResolvedValueOnce(tokenResponse())
      .mockRejectedValueOnce(new DOMException("upstream echoed merchant-password", "TimeoutError"));
    vi.stubGlobal("fetch", outbound);
    const error = await new DigipayProvider(merchant).requestPayment(input).catch((failure: unknown) => failure);
    expect(error).toMatchObject({ reason: "TIMEOUT", stage: "ticket" });
    expect(String(error)).not.toContain("merchant-password");
    expect(outbound.mock.calls[1]![1].signal).toBeInstanceOf(AbortSignal);
  });

  it.each([undefined, "javascript:alert(1)", "https://attacker.example/checkout"])("rejects missing or untrusted redirect %s", async (redirectUrl) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse({ result: { status: 0 }, ticket: "ticket", redirectUrl })));
    await expect(new DigipayProvider(merchant).requestPayment(input)).rejects.toMatchObject({ reason: "INVALID_RESPONSE", stage: "ticket" });
  });

  it("retries unauthorized tickets once with refreshed auth and the same persisted provider ID", async () => {
    const outbound = vi.fn().mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse({}, 401))
      .mockResolvedValueOnce(jsonResponse({ access_token: "fresh-token", expires_in: 3600 }))
      .mockResolvedValueOnce(ticketResponse());
    vi.stubGlobal("fetch", outbound);
    const result = await new DigipayProvider(merchant).requestPayment({ ...input, paymentAttemptId: "998b6759-8411-447d-a677-14ff65656f16" });
    expect(result.authority).toBe("dp_998b6759-8411-447d-a677-14ff65656f16");
    const before = JSON.parse(outbound.mock.calls[1]![1].body as string);
    const after = JSON.parse(outbound.mock.calls[3]![1].body as string);
    expect(before.providerId).toBe(result.authority);
    expect(after.providerId).toBe(result.authority);
    expect(outbound.mock.calls[3]![1].headers.Authorization).toBe("Bearer fresh-token");
  });

  it("uses merchant basket identifiers and consumable product type for BNPL", async () => {
    const outbound = vi.fn().mockResolvedValueOnce(tokenResponse()).mockResolvedValueOnce(ticketResponse());
    vi.stubGlobal("fetch", outbound);
    await new DigipayProvider({ ...merchant, basket: { sellerId: "rice-seller", supplierId: "rice-mill", categoryId: "merchant-grocery-category" } })
      .requestPayment({ ...input, mobile: "۰۹۱۲۳۴۵۶۷۸۹" });
    const payload = JSON.parse(outbound.mock.calls[1]![1].body as string);
    expect(payload.cellNumber).toBe("09123456789");
    expect(payload.basketDetailsDto.items[0]).toMatchObject({ sellerId: "rice-seller", supplierId: "rice-mill", categoryId: "merchant-grocery-category", productType: 2 });
  });

  it("does not verify a callback with a foreign provider ID or an absent purchase type", async () => {
    const outbound = vi.fn();
    vi.stubGlobal("fetch", outbound);
    const provider = new DigipayProvider(merchant);
    await expect(provider.verifyPayment("persisted-id", input.amountRial, { providerId: "foreign-id", trackingCode: "trk", type: "13" }))
      .rejects.toMatchObject({ reason: "INVALID_REQUEST", stage: "verification" });
    await expect(provider.verifyPayment("persisted-id", input.amountRial, { providerId: "persisted-id", trackingCode: "trk" }))
      .rejects.toMatchObject({ reason: "INVALID_REQUEST", stage: "verification" });
    expect(outbound).not.toHaveBeenCalled();
  });

  it.each([{ amount: 1 }, { providerId: "different-order" }, { trackingCode: "different-payment" }])("rejects a successful response whose transaction snapshot differs: %o", async (override) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(tokenResponse())
      .mockResolvedValueOnce(jsonResponse({ result: { status: 0 }, providerId: "persisted-id", trackingCode: "trk", amount: input.amountRial, ...override })));
    await expect(new DigipayProvider(merchant).verifyPayment("persisted-id", input.amountRial, { providerId: "persisted-id", trackingCode: "trk", type: "13" }))
      .rejects.toMatchObject({ reason: "VERIFICATION_MISMATCH", stage: "verification" });
  });
});

describe("DigipayProvider.getAccessToken()", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("authenticates using Basic auth and returns access token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        access_token: "test_token_12345",
        refresh_token: "test_refresh_98765",
        expires_in: 3600,
        token_type: "bearer",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new DigipayProvider({
      clientId: "merchant-client",
      clientSecret: "merchant-secret",
      username: "test_user",
      password: "test_password",
      sandbox: true,
    });

    const token = await provider.getAccessToken();
    expect(token).toBe("test_token_12345");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://uat.mydigipay.info/digipay/api/oauth/token");

    const expectedBasic = Buffer.from("merchant-client:merchant-secret").toString("base64");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: `Basic ${expectedBasic}`,
    });

    const body = (init as RequestInit).body as FormData;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("grant_type")).toBe("password");
    expect(body.get("username")).toBe("test_user");
    expect(body.get("password")).toBe("test_password");
  });

  it("caches the token and does not re-fetch before expiry", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        access_token: "cached_token",
        expires_in: 3600,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    const t1 = await provider.getAccessToken();
    const t2 = await provider.getAccessToken();
    expect(t1).toBe("cached_token");
    expect(t2).toBe("cached_token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws error when auth fails with error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            result: {
              status: 2008,
              message: "نام کاربری یا رمز عبور اشتباه است",
            },
          },
          401,
        ),
      ),
    );

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    await expect(provider.getAccessToken()).rejects.toMatchObject({ reason: "AUTHENTICATION_FAILED", stage: "authentication", httpStatus: 401 });
  });
});

describe("DigipayProvider.requestPayment()", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("creates a ticket with amount in Rial and returns redirectUrl", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: "mock_jwt_token",
          expires_in: 3600,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          result: {
            status: 0,
            message: "عملیات با موفقیت انجام شد",
          },
          ticket: "DP-TICKET-998877",
          redirectUrl: "https://api.mydigipay.com/digipay/api/ipg/pay?ticket=DP-TICKET-998877",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new DigipayProvider({
      clientId: "merchant-client",
      clientSecret: "merchant-secret",
      username: "user",
      password: "pwd",
      sandbox: false,
    });

    const result = await provider.requestPayment({
      amountRial: rial(5_930_000),
      description: "سفارش برنج طارم",
      callbackUrl: "https://azdast.ir/pay/callback",
      mobile: "+989123456789",
      orderNumber: "ORD-1405-101",
    });

    expect(result.authority).toMatch(/^dp_[a-f0-9-]{36}$/);
    expect(result.redirectUrl).toBe("https://api.mydigipay.com/digipay/api/ipg/pay?ticket=DP-TICKET-998877");

    // Second call is ticket creation
    const [ticketUrl, ticketInit] = fetchMock.mock.calls[1]!;
    expect(String(ticketUrl)).toBe("https://api.mydigipay.com/digipay/api/tickets/business?type=11");
    expect((ticketInit as RequestInit).headers).toMatchObject({
      Authorization: "Bearer mock_jwt_token",
      "Digipay-Version": "2022-02-02",
    });

    const parsedBody = JSON.parse((ticketInit as RequestInit).body as string);
    expect(parsedBody.providerId).toBe(result.authority);
    expect(parsedBody.basketDetailsDto).toBeUndefined();
    expect(parsedBody.amount).toBe(5_930_000); // Rial
    expect(parsedBody.cellNumber).toBe("09123456789");
    expect(parsedBody.callbackUrl).toBe("https://azdast.ir/pay/callback");
  });

  it("throws when DigiPay returns non-zero status on ticket creation", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ access_token: "token", expires_in: 3600 }))
        .mockResolvedValueOnce(
          jsonResponse({
            result: {
              status: 1002,
              message: "موجودی درگاه کافی نیست",
            },
          }),
        ),
    );

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    await expect(
      provider.requestPayment({
        amountRial: rial(1_000_000),
        description: "سفارش",
        mobile: "09123456789",
        callbackUrl: "https://azdast.ir/pay/callback",
      }),
    ).rejects.toMatchObject({ reason: "REQUEST_FAILED", stage: "ticket", providerStatus: 1002 });
  });
});

describe("DigipayProvider.verifyPayment()", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("verifies payment successfully with status 0 and returns refId", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ access_token: "token", expires_in: 3600 }))
      .mockResolvedValueOnce(
        jsonResponse({
          result: {
            status: 0,
            message: "تراکنش با موفقیت تایید شد",
          },
          trackingCode: "TRK-1405-778899",
          providerId: "ORD-1",
          amount: 5_000_000,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    const result = await provider.verifyPayment("ORD-1", rial(5_000_000), {
      trackingCode: "TRK-1405-778899",
      providerId: "ORD-1",
      type: "0",
    });

    expect(result.success).toBe(true);
    expect(result.refId).toBe("TRK-1405-778899");

    const [verifyUrl, verifyInit] = fetchMock.mock.calls[1]!;
    expect(String(verifyUrl)).toBe("https://api.mydigipay.com/digipay/api/purchases/verify?type=0");
    const body = JSON.parse((verifyInit as RequestInit).body as string);
    expect(body.trackingCode).toBe("TRK-1405-778899");
    expect(body.providerId).toBe("ORD-1");
  });

  it("returns failure when verify status is not 0", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ access_token: "token", expires_in: 3600 }))
        .mockResolvedValueOnce(
          jsonResponse({
            result: {
              status: 1005,
              message: "تراکنش قبلا تایید شده است یا لغو گردید",
            },
          }),
        ),
    );

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    const result = await provider.verifyPayment("ORD-1", rial(5_000_000), { trackingCode: "TRK-1", providerId: "ORD-1", type: "13" });
    expect(result.success).toBe(false);
    expect(result.failureReason).toBe("تراکنش توسط دیجی‌پی تأیید نشد.");
  });
});
