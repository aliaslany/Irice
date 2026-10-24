import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ConsoleSmsSender,
  FallbackSmsSender,
  KavenegarSmsSender,
  MELIPAYAMAK_ERROR_MESSAGES,
  MelipayamakSmsSender,
  defaultSmsSender,
} from "./sms";

describe("KavenegarSmsSender", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts to the Kavenegar lookup endpoint with the code as the token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const sender = new KavenegarSmsSender("test-api-key", "irice-otp");
    await sender.sendOtp("09123456789", "12345");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("api.kavenegar.com/v1/test-api-key/verify/lookup.json");
    expect(String(url)).toContain("receptor=09123456789");
    expect(String(url)).toContain("token=12345");
    expect(String(url)).toContain("template=irice-otp");
    expect(init).toMatchObject({ method: "POST" });
  });

  it("throws with the response body when the gateway rejects the send", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("invalid api key", { status: 401 })),
    );
    const sender = new KavenegarSmsSender("bad-key", "irice-otp");
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(/401/);
  });
});

describe("MelipayamakSmsSender", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("posts url-encoded payload to BaseServiceNumber endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Value: "29482948293", RetStatus: 1, StrRetStatus: "Ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const sender = new MelipayamakSmsSender("test-user", "test-pass", 89123);
    await sender.sendOtp("09123456789", "54321");

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    });

    const bodyParams = new URLSearchParams(init?.body as string);
    expect(bodyParams.get("username")).toBe("test-user");
    expect(bodyParams.get("password")).toBe("test-pass");
    expect(bodyParams.get("text")).toBe("54321");
    expect(bodyParams.get("to")).toBe("09123456789");
    expect(bodyParams.get("bodyId")).toBe("89123");
  });

  it("supports custom endpoint when passed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Value: "1000000", RetStatus: 1 }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const customUrl = "https://custom-proxy.internal/api/SendSMS/BaseServiceNumber";
    const sender = new MelipayamakSmsSender("u", "p", "999", customUrl);
    await sender.sendOtp("09123456789", "11111");

    expect(fetchMock.mock.calls[0]![0]).toBe(customUrl);
  });

  it("throws with descriptive Persian error when Melipayamak returns a known error code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ Value: "0", RetStatus: 0, StrRetStatus: "Failed" }), {
          status: 200,
        }),
      ),
    );

    const sender = new MelipayamakSmsSender("wrong-user", "wrong-pass", 1234);
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(
      MELIPAYAMAK_ERROR_MESSAGES[0],
    );
  });

  it("throws error for blacklist code (35)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ Value: "35", RetStatus: 0, StrRetStatus: "Blacklist" }), {
          status: 200,
        }),
      ),
    );

    const sender = new MelipayamakSmsSender("u", "p", 1234);
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(
      MELIPAYAMAK_ERROR_MESSAGES[35],
    );
  });

  it("throws error when HTTP status is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Service Unavailable", { status: 503 })),
    );

    const sender = new MelipayamakSmsSender("u", "p", 1234);
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(/HTTP 503/);
  });

  it("throws error when response body is not valid JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Internal Server Error", { status: 200 })),
    );

    const sender = new MelipayamakSmsSender("u", "p", 1234);
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(
      /invalid JSON response/,
    );
  });
});

describe("FallbackSmsSender", () => {
  it("uses primary provider when primary succeeds", async () => {
    const primary = { sendOtp: vi.fn().mockResolvedValue(undefined) };
    const fallback = { sendOtp: vi.fn().mockResolvedValue(undefined) };
    const logger = vi.fn();

    const sender = new FallbackSmsSender(primary, fallback, logger);
    await sender.sendOtp("09123456789", "12345");

    expect(primary.sendOtp).toHaveBeenCalledWith("09123456789", "12345");
    expect(fallback.sendOtp).not.toHaveBeenCalled();
    expect(logger).not.toHaveBeenCalled();
  });

  it("falls back to secondary provider when primary fails", async () => {
    const primary = {
      sendOtp: vi.fn().mockRejectedValue(new Error("Melipayamak gateway timed out")),
    };
    const fallback = { sendOtp: vi.fn().mockResolvedValue(undefined) };
    const logger = vi.fn();

    const sender = new FallbackSmsSender(primary, fallback, logger);
    await sender.sendOtp("09123456789", "12345");

    expect(primary.sendOtp).toHaveBeenCalledWith("09123456789", "12345");
    expect(fallback.sendOtp).toHaveBeenCalledWith("09123456789", "12345");
    expect(logger).toHaveBeenCalledOnce();
    expect(logger.mock.calls[0]![0]).toContain("Primary SMS provider failed");
  });

  it("throws aggregate error if both primary and fallback fail", async () => {
    const primary = {
      sendOtp: vi.fn().mockRejectedValue(new Error("Melipayamak error 0")),
    };
    const fallback = {
      sendOtp: vi.fn().mockRejectedValue(new Error("Kavenegar error 401")),
    };
    const logger = vi.fn();

    const sender = new FallbackSmsSender(primary, fallback, logger);
    await expect(sender.sendOtp("09123456789", "12345")).rejects.toThrow(
      /Both primary and fallback SMS providers failed.*Melipayamak error 0.*Kavenegar error 401/,
    );

    expect(primary.sendOtp).toHaveBeenCalledWith("09123456789", "12345");
    expect(fallback.sendOtp).toHaveBeenCalledWith("09123456789", "12345");
  });
});

describe("defaultSmsSender", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.MELIPAYAMAK_USERNAME;
    delete process.env.MELIPAYAMAK_PASSWORD;
    delete process.env.MELIPAYAMAK_BODY_ID;
    delete process.env.MELIPAYAMAK_ENDPOINT;
    delete process.env.KAVENEGAR_API_KEY;
    delete process.env.KAVENEGAR_OTP_TEMPLATE;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns ConsoleSmsSender when no providers are configured", () => {
    const sender = defaultSmsSender();
    expect(sender).toBeInstanceOf(ConsoleSmsSender);
  });

  it("returns MelipayamakSmsSender when only Melipayamak is configured", () => {
    process.env.MELIPAYAMAK_USERNAME = "meli-user";
    process.env.MELIPAYAMAK_PASSWORD = "meli-password";
    process.env.MELIPAYAMAK_BODY_ID = "55555";

    const sender = defaultSmsSender();
    expect(sender).toBeInstanceOf(MelipayamakSmsSender);
    const meli = sender as MelipayamakSmsSender;
    expect(meli.username).toBe("meli-user");
    expect(meli.bodyId).toBe("55555");
  });

  it("returns KavenegarSmsSender when only Kavenegar is configured", () => {
    process.env.KAVENEGAR_API_KEY = "kav-key";
    process.env.KAVENEGAR_OTP_TEMPLATE = "my-template";

    const sender = defaultSmsSender();
    expect(sender).toBeInstanceOf(KavenegarSmsSender);
    const kav = sender as KavenegarSmsSender;
    expect(kav.apiKey).toBe("kav-key");
    expect(kav.template).toBe("my-template");
  });

  it("returns FallbackSmsSender with Melipayamak primary and Kavenegar backup when both configured", () => {
    process.env.MELIPAYAMAK_USERNAME = "meli-user";
    process.env.MELIPAYAMAK_PASSWORD = "meli-password";
    process.env.MELIPAYAMAK_BODY_ID = "55555";
    process.env.KAVENEGAR_API_KEY = "kav-key";
    process.env.KAVENEGAR_OTP_TEMPLATE = "irice-otp";

    const sender = defaultSmsSender();
    expect(sender).toBeInstanceOf(FallbackSmsSender);

    const fallback = sender as FallbackSmsSender;
    expect(fallback.primary).toBeInstanceOf(MelipayamakSmsSender);
    expect(fallback.fallback).toBeInstanceOf(KavenegarSmsSender);

    const primaryMeli = fallback.primary as MelipayamakSmsSender;
    expect(primaryMeli.username).toBe("meli-user");

    const backupKav = fallback.fallback as KavenegarSmsSender;
    expect(backupKav.apiKey).toBe("kav-key");
  });
});

describe("Order lifecycle SMS notifications", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Melipayamak sends pattern-based SMS when order bodyId is configured", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ Value: "123456", RetStatus: 1, StrRetStatus: "Ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const sender = new MelipayamakSmsSender("user", "pass", "100", undefined, {
      orderPlacedBodyId: "201",
      orderPaidBodyId: "202",
      orderShippedBodyId: "203",
      orderCancelledBodyId: "204",
      orderSuspendedBodyId: "205",
    });

    await sender.sendOrderPlaced({
      mobile: "09121112233",
      recipientName: "علی اصلانی",
      orderNumber: "IR-1234",
      totalToman: 500000,
    });
    const paramsPlaced = new URLSearchParams(fetchMock.mock.calls[0]![1]?.body as string);
    expect(paramsPlaced.get("bodyId")).toBe("201");
    expect(paramsPlaced.get("to")).toBe("09121112233");
    expect(paramsPlaced.get("text")).toContain("IR-1234");

    await sender.sendOrderPaid({
      mobile: "09121112233",
      recipientName: "علی اصلانی",
      orderNumber: "IR-1234",
      amountToman: 500000,
      refId: "REF-999",
    });
    const paramsPaid = new URLSearchParams(fetchMock.mock.calls[1]![1]?.body as string);
    expect(paramsPaid.get("bodyId")).toBe("202");
    expect(paramsPaid.get("text")).toContain("REF-999");

    await sender.sendOrderShipped({
      mobile: "09121112233",
      recipientName: "علی اصلانی",
      orderNumber: "IR-1234",
      shippingMethodTitle: "پست پیشتاز",
      trackingCode: "POST-777",
    });
    const paramsShipped = new URLSearchParams(fetchMock.mock.calls[2]![1]?.body as string);
    expect(paramsShipped.get("bodyId")).toBe("203");
    expect(paramsShipped.get("text")).toContain("POST-777");

    await sender.sendOrderCancelled({
      mobile: "09121112233",
      recipientName: "علی اصلانی",
      orderNumber: "IR-1234",
      reason: "عدم تایید پرداخت",
    });
    const paramsCancelled = new URLSearchParams(fetchMock.mock.calls[3]![1]?.body as string);
    expect(paramsCancelled.get("bodyId")).toBe("204");
    expect(paramsCancelled.get("text")).toBe("علی اصلانی;IR-1234");

    await sender.sendOrderSuspended({
      mobile: "09121112233",
      recipientName: "علی اصلانی",
      orderNumber: "IR-1234",
      reason: "نقص در اطلاعات",
    });
    const paramsSuspended = new URLSearchParams(fetchMock.mock.calls[4]![1]?.body as string);
    expect(paramsSuspended.get("bodyId")).toBe("205");
    expect(paramsSuspended.get("text")).toBe("علی اصلانی;IR-1234;نقص در اطلاعات");
  });

  it("Melipayamak falls back to plain SMS when bodyId is not configured", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ Value: "998877", RetStatus: 1, StrRetStatus: "Ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const sender = new MelipayamakSmsSender("user", "pass", "100", undefined, {});
    await sender.sendOrderPlaced({
      mobile: "09121112233",
      recipientName: "مشتری گرامی",
      orderNumber: "IR-5555",
      totalToman: 750000,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toContain("SendSMS/SendSMS");
    const bodyParams = new URLSearchParams(init?.body as string);
    expect(bodyParams.get("to")).toBe("09121112233");
    expect(bodyParams.get("text")).toContain("IR-5555");
  });

  it("Kavenegar sends lookup pattern when template is configured and plain SMS when not", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(new Response("", { status: 200 }))
    );
    vi.stubGlobal("fetch", fetchMock);

    const senderWithTemplates = new KavenegarSmsSender("kav-key", "otp-temp", {
      orderPlacedTemplate: "placed-temp",
      orderShippedTemplate: "shipped-temp",
    });

    await senderWithTemplates.sendOrderPlaced({
      mobile: "09120000000",
      recipientName: "رضا",
      orderNumber: "IR-9999",
      totalToman: 300000,
    });
    expect(String(fetchMock.mock.calls[0]![0])).toContain("verify/lookup.json");
    expect(String(fetchMock.mock.calls[0]![0])).toContain("template=placed-temp");

    await senderWithTemplates.sendOrderPaid({
      mobile: "09120000000",
      recipientName: "رضا",
      orderNumber: "IR-9999",
      amountToman: 300000,
    });
    expect(String(fetchMock.mock.calls[1]![0])).toContain("sms/send.json");
  });

  it("FallbackSmsSender switches from Melipayamak to Kavenegar when primary fails for order notifications", async () => {
    const primaryMock = {
      sendOtp: vi.fn(),
      sendOrderPlaced: vi.fn().mockRejectedValue(new Error("Melipayamak down")),
      sendOrderPaid: vi.fn().mockRejectedValue(new Error("Melipayamak down")),
      sendOrderShipped: vi.fn().mockRejectedValue(new Error("Melipayamak down")),
      sendOrderCancelled: vi.fn().mockRejectedValue(new Error("Melipayamak down")),
    };
    const fallbackMock = {
      sendOtp: vi.fn(),
      sendOrderPlaced: vi.fn().mockResolvedValue(undefined),
      sendOrderPaid: vi.fn().mockResolvedValue(undefined),
      sendOrderShipped: vi.fn().mockResolvedValue(undefined),
      sendOrderCancelled: vi.fn().mockResolvedValue(undefined),
    };

    const sender = new FallbackSmsSender(primaryMock, fallbackMock, () => {});

    await sender.sendOrderPlaced({
      mobile: "09120000000",
      recipientName: "تست",
      orderNumber: "IR-TEST",
      totalToman: 100000,
    });
    expect(primaryMock.sendOrderPlaced).toHaveBeenCalledOnce();
    expect(fallbackMock.sendOrderPlaced).toHaveBeenCalledOnce();

    await sender.sendOrderShipped({
      mobile: "09120000000",
      recipientName: "تست",
      orderNumber: "IR-TEST",
      shippingMethodTitle: "پست پیشتاز",
      trackingCode: "TRK-123",
    });
    expect(primaryMock.sendOrderShipped).toHaveBeenCalledOnce();
    expect(fallbackMock.sendOrderShipped).toHaveBeenCalledOnce();
  });

  it("ConsoleSmsSender executes without throwing", async () => {
    const consoleSender = new ConsoleSmsSender();
    await expect(
      consoleSender.sendOrderPlaced({
        mobile: "09120000000",
        recipientName: "تست",
        orderNumber: "IR-CON",
        totalToman: 120000,
      }),
    ).resolves.not.toThrow();

    await expect(
      consoleSender.sendOrderShipped({
        mobile: "09120000000",
        recipientName: "تست",
        orderNumber: "IR-CON",
        shippingMethodTitle: "تیپاکس",
        trackingCode: "TIP-1122",
      }),
    ).resolves.not.toThrow();
  });
});
