import { afterEach, describe, expect, it, vi } from "vitest";
import { rial } from "../../globals/money";
import { DigipayProvider } from "./digipay";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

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
      clientId: "ir1ce-client-id",
      clientSecret: "0sJStyBO-28jG#h",
      username: "test_user",
      password: "test_password",
      sandbox: true,
    });

    const token = await provider.getAccessToken();
    expect(token).toBe("test_token_12345");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("https://uat.mydigipay.info/digipay/api/oauth/token");

    const expectedBasic = Buffer.from("ir1ce-client-id:0sJStyBO-28jG#h").toString("base64");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: `Basic ${expectedBasic}`,
    });

    const body = (init as RequestInit).body as string;
    expect(body).toContain("grant_type=password");
    expect(body).toContain("username=test_user");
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

    await expect(provider.getAccessToken()).rejects.toThrow(/نام کاربری یا رمز عبور اشتباه است/);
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
      clientId: "ir1ce-client-id",
      clientSecret: "0sJStyBO-28jG#h",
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

    expect(result.authority).toBe("DP-TICKET-998877");
    expect(result.redirectUrl).toBe("https://api.mydigipay.com/digipay/api/ipg/pay?ticket=DP-TICKET-998877");

    // Second call is ticket creation
    const [ticketUrl, ticketInit] = fetchMock.mock.calls[1]!;
    expect(String(ticketUrl)).toBe("https://api.mydigipay.com/digipay/api/tickets/business?type=11");
    expect((ticketInit as RequestInit).headers).toMatchObject({
      Authorization: "Bearer mock_jwt_token",
      "Digipay-Version": "2022-02-02",
    });

    const parsedBody = JSON.parse((ticketInit as RequestInit).body as string);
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
        callbackUrl: "https://azdast.ir/pay/callback",
      }),
    ).rejects.toThrow(/موجودی درگاه کافی نیست/);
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
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const provider = new DigipayProvider({
      clientId: "id",
      clientSecret: "secret",
      username: "u",
      password: "p",
    });

    const result = await provider.verifyPayment("TICKET-123", rial(5_000_000), {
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

    const result = await provider.verifyPayment("TICKET-123", rial(5_000_000));
    expect(result.success).toBe(false);
    expect(result.failureReason).toContain("تراکنش قبلا تایید شده است یا لغو گردید");
  });
});
