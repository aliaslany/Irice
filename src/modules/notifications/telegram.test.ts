import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  sendTelegramMessage,
  notifyOrderPlacedTelegram,
  notifyOrderPaidTelegram,
} from "./telegram";
import * as storeSettingsModule from "../settings/store-settings";

describe("telegram notifications", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    storeSettingsModule.invalidateSettingsCache();
  });

  it("returns error when bot token or chat ID is missing", async () => {
    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValueOnce({
      telegramBotToken: null,
      telegramChatId: null,
      telegramNotifyEnabled: false,
    } as any);

    const result = await sendTelegramMessage("test message");
    expect(result.success).toBe(false);
    expect(result.error).toContain("تنظیم نشده است");
  });

  it("sends message successfully when token and chat id are provided", async () => {
    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValueOnce({
      telegramBotToken: null,
      telegramChatId: null,
      telegramNotifyEnabled: true,
    } as any);

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendTelegramMessage("test message", {
      botToken: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
      chatId: "987654321",
    });

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.telegram.org/bot123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11/sendMessage",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          chat_id: "987654321",
          text: "test message",
          parse_mode: "Markdown",
        }),
      })
    );
  });

  it("uses custom telegramApiUrl when provided in override or settings", async () => {
    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValueOnce({
      telegramBotToken: null,
      telegramChatId: null,
      telegramNotifyEnabled: true,
    } as any);

    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await sendTelegramMessage("test message", {
      botToken: "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11",
      chatId: "987654321",
      telegramApiUrl: "https://my-proxy.workers.dev",
    });

    expect(result.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://my-proxy.workers.dev/bot123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11/sendMessage",
      expect.anything()
    );
  });

  it("formats order placed message with template placeholders", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ ok: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValue({
      telegramBotToken: "TEST_TOKEN",
      telegramChatId: "TEST_CHAT_ID",
      telegramNotifyEnabled: true,
      telegramNotifyOnNewOrder: true,
      telegramNewOrderTemplate: "سفارش {orderNumber} برای {customerName} با مبلغ {totalAmount} ثبت شد.",
    } as any);

    await notifyOrderPlacedTelegram({
      orderNumber: "ORD-999",
      customerName: "علی احمدی",
      mobile: "09123456789",
      totalToman: 150000,
      paymentMethod: "پرداخت آنلاین",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const callArgs = fetchMock.mock.calls[0];
    expect(callArgs).toBeDefined();
    const body = JSON.parse(String((callArgs![1] as { body?: string })?.body ?? "{}"));
    expect(body.text).toContain("ORD-999");
    expect(body.text).toContain("علی احمدی");
  });

  it("does not send message if notification is disabled", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValueOnce({
      telegramBotToken: "TEST_TOKEN",
      telegramChatId: "TEST_CHAT_ID",
      telegramNotifyEnabled: false,
      telegramNotifyOnNewOrder: true,
    } as any);

    await notifyOrderPlacedTelegram({
      orderNumber: "ORD-999",
      customerName: "علی احمدی",
      mobile: "09123456789",
      totalToman: 150000,
      paymentMethod: "پرداخت آنلاین",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("bounds optional GitHub repository_dispatch calls with an AbortSignal", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_test_token_1234567890");
    vi.stubEnv("GITHUB_REPOSITORY", "aliaslany/Irice");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    vi.spyOn(storeSettingsModule, "getStoreSettings").mockResolvedValue({
      telegramBotToken: "TEST_TOKEN",
      telegramChatId: "TEST_CHAT_ID",
      telegramNotifyEnabled: true,
      telegramNotifyOnNewOrder: true,
      telegramNewOrderTemplate: "سفارش {orderNumber}",
    } as any);

    await notifyOrderPlacedTelegram({
      orderNumber: "ORD-1000",
      customerName: "سارا",
      mobile: "09123456789",
      totalToman: 200_000,
      paymentMethod: "پرداخت آنلاین",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const dispatchInit = fetchMock.mock.calls[1]?.[1] as { signal?: AbortSignal } | undefined;
    expect(dispatchInit?.signal).toBeInstanceOf(AbortSignal);
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
});
