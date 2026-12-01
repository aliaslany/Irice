import { getStoreSettings } from "../settings/store-settings";
import { toPersianDigits } from "../../globals/digits";

export interface OrderPlacedNotificationData {
  orderNumber: string;
  customerName: string;
  mobile: string;
  totalToman: number;
  paymentMethod: string;
  shippingMethod?: string | undefined;
  destination?: string | undefined;
  itemsSummary?: string | undefined;
  date?: string | undefined;
}

export interface OrderPaidNotificationData {
  orderNumber: string;
  customerName: string;
  refId: string;
  totalToman: number;
  date?: string | undefined;
}

export interface ReceiptUploadedNotificationData {
  orderNumber: string;
  customerName: string;
  trackingCode: string;
  cardLastFour?: string | undefined;
  totalToman: number;
  receiptNote?: string | undefined;
  date?: string | undefined;
}

export interface ReturnRequestedNotificationData {
  orderNumber: string;
  customerName: string;
  mobile: string;
  reason: string;
  date?: string | undefined;
}

function getFormattedJalaliDate(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Tehran",
    }).format(new Date());
  } catch {
    return new Date().toLocaleString("fa-IR");
  }
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  let result = template;
  for (const [key, val] of Object.entries(vars)) {
    result = result.replaceAll(`{${key}}`, val);
  }
  return result;
}

export async function sendTelegramMessage(
  text: string,
  overrideConfig?: { botToken?: string | null | undefined; chatId?: string | null | undefined; telegramApiUrl?: string | null | undefined },
): Promise<{ success: boolean; error?: string }> {
  let baseUrl = "https://api.telegram.org";
  try {
    const settings = await getStoreSettings();
    const token = overrideConfig?.botToken || settings.telegramBotToken;
    const chatId = overrideConfig?.chatId || settings.telegramChatId;
    const rawUrl = overrideConfig?.telegramApiUrl || settings.telegramApiUrl;
    if (rawUrl && rawUrl.trim().length > 0) {
      baseUrl = rawUrl.trim().replace(/\/+$/, "");
    }

    if (!token || !chatId) {
      return { success: false, error: "توکن ربات یا شناسه چت تنظیم نشده است." };
    }

    const endpoint = `${baseUrl}/bot${token.trim()}/sendMessage`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
        parse_mode: "Markdown",
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeout));

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      return { success: false, error: `خطای تلگرام (${response.status}): ${errBody}` };
    }

    return { success: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isTimeoutOrAborted = message.includes("abort") || message.includes("timeout") || message.includes("ETIMEDOUT") || message.includes("ECONNREFUSED");
    const isConnectionFailure = isTimeoutOrAborted || message.includes("fetch failed");
    let errorDetail = `عدم امکان برقراری ارتباط با تلگرام: ${message}`;
    if (isConnectionFailure && baseUrl.includes("api.telegram.org")) {
      errorDetail += " (علت احتمالی: سرور در ایران قرار دارد و api.telegram.org فیلتر است. لطفاً در فیلد «آدرس پروکسی معکوس»، یک آدرس Cloudflare Worker یا پروکسی ثبت کنید).";
    }
    return { success: false, error: errorDetail };
  }
}

/**
 * Trigger GitHub Actions repository_dispatch if configured.
 */
async function triggerGitHubDispatch(eventType: string, clientPayload: Record<string, unknown>): Promise<void> {
  const ghToken = process.env.GITHUB_TOKEN;
  const ghRepo = process.env.GITHUB_REPOSITORY; // e.g. "aliaslany/Irice"
  if (!ghToken || !ghRepo) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`https://api.github.com/repos/${ghRepo}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ghToken}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        event_type: eventType,
        client_payload: clientPayload,
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking
  } finally {
    clearTimeout(timeout);
  }
}

export async function notifyOrderPlacedTelegram(data: OrderPlacedNotificationData): Promise<void> {
  const settings = await getStoreSettings();
  if (!settings.telegramNotifyEnabled || !settings.telegramNotifyOnNewOrder) return;

  const dateStr = data.date || getFormattedJalaliDate();
  const formattedToman = toPersianDigits(data.totalToman.toLocaleString("fa-IR"));
  const vars: Record<string, string> = {
    orderNumber: data.orderNumber,
    customerName: data.customerName,
    mobile: data.mobile,
    totalAmount: formattedToman,
    paymentMethod: data.paymentMethod,
    shippingMethod: data.shippingMethod || "پست یا باربری",
    destination: data.destination || "نامشخص",
    itemsSummary: data.itemsSummary || "ثبت شده در فاکتور",
    date: dateStr,
  };

  const message = renderTemplate(settings.telegramNewOrderTemplate || "", vars);
  await sendTelegramMessage(message);

  // Trigger optional GitHub Actions workflow
  await triggerGitHubDispatch("new_order", {
    order_number: data.orderNumber,
    customer_name: data.customerName,
    mobile: data.mobile,
    total_amount: formattedToman,
    payment_method: data.paymentMethod,
    date: dateStr,
  });
}

export async function notifyOrderPaidTelegram(data: OrderPaidNotificationData): Promise<void> {
  const settings = await getStoreSettings();
  if (!settings.telegramNotifyEnabled || !settings.telegramNotifyOnPaid) return;

  const dateStr = data.date || getFormattedJalaliDate();
  const formattedToman = toPersianDigits(data.totalToman.toLocaleString("fa-IR"));
  const vars: Record<string, string> = {
    orderNumber: data.orderNumber,
    customerName: data.customerName,
    refId: data.refId,
    totalAmount: formattedToman,
    date: dateStr,
  };

  const message = renderTemplate(settings.telegramPaidTemplate || "", vars);
  await sendTelegramMessage(message);

  await triggerGitHubDispatch("order_paid", {
    order_number: data.orderNumber,
    customer_name: data.customerName,
    ref_id: data.refId,
    total_amount: formattedToman,
    date: dateStr,
  });
}

export async function notifyReceiptUploadedTelegram(data: ReceiptUploadedNotificationData): Promise<void> {
  const settings = await getStoreSettings();
  if (!settings.telegramNotifyEnabled || !settings.telegramNotifyOnReceiptUploaded) return;

  const dateStr = data.date || getFormattedJalaliDate();
  const formattedToman = toPersianDigits(data.totalToman.toLocaleString("fa-IR"));
  const vars: Record<string, string> = {
    orderNumber: data.orderNumber,
    customerName: data.customerName,
    trackingCode: data.trackingCode,
    cardLastFour: data.cardLastFour || "ثبت‌نشده",
    totalAmount: formattedToman,
    receiptNote: data.receiptNote || "بدون یادداشت",
    date: dateStr,
  };

  const message = renderTemplate(settings.telegramReceiptTemplate || "", vars);
  await sendTelegramMessage(message);

  await triggerGitHubDispatch("receipt_uploaded", {
    order_number: data.orderNumber,
    customer_name: data.customerName,
    tracking_code: data.trackingCode,
    total_amount: formattedToman,
    date: dateStr,
  });
}

export async function notifyReturnRequestedTelegram(data: ReturnRequestedNotificationData): Promise<void> {
  const settings = await getStoreSettings();
  if (!settings.telegramNotifyEnabled || !settings.telegramNotifyOnReturnRequest) return;

  const dateStr = data.date || getFormattedJalaliDate();
  const vars: Record<string, string> = {
    orderNumber: data.orderNumber,
    customerName: data.customerName,
    mobile: data.mobile,
    reason: data.reason,
    date: dateStr,
  };

  const message = renderTemplate(settings.telegramReturnTemplate || "", vars);
  await sendTelegramMessage(message);

  await triggerGitHubDispatch("return_requested", {
    order_number: data.orderNumber,
    customer_name: data.customerName,
    mobile: data.mobile,
    reason: data.reason,
    date: dateStr,
  });
}
