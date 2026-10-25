/**
 * SMS delivery for OTP codes and order lifecycle transactional notifications.
 *
 * Architecture:
 * - `ConsoleSmsSender`: Development/test default. Logs Persian messages to console.
 * - `MelipayamakSmsSender`: Primary production adapter.
 *     * Uses `BaseServiceNumber` with pattern `bodyId` (bypasses telecom blacklists).
 *     * Supports plain SMS (`SendSMS`) when no specific pattern is configured.
 * - `KavenegarSmsSender`: Backup/fallback adapter.
 *     * Uses `verify/lookup.json` when template is configured.
 *     * Uses standard `sms/send.json` when no template is configured.
 * - `FallbackSmsSender`: Wraps primary and backup sender, transparently switching
 *     to Kavenegar if Melipayamak fails.
 * - `notifyOrderPlaced`, `notifyOrderPaid`, `notifyOrderShipped`, `notifyOrderCancelled`:
 *     Convenient safe helpers for the order lifecycle.
 */

export interface OrderPlacedNotification {
  mobile: string;
  recipientName: string;
  orderNumber: string;
  totalToman: number;
  paymentMethod?: string | undefined;
}

export interface OrderPaidNotification {
  mobile: string;
  recipientName: string;
  orderNumber: string;
  amountToman: number;
  refId?: string | undefined;
}

export interface OrderShippedNotification {
  mobile: string;
  recipientName: string;
  orderNumber: string;
  shippingMethodTitle: string;
  trackingCode?: string | undefined;
}

export interface OrderCancelledNotification {
  mobile: string;
  recipientName: string;
  orderNumber: string;
  reason?: string | undefined;
}

export interface OrderSuspendedNotification {
  mobile: string;
  recipientName: string;
  orderNumber: string;
  reason: string;
}

export interface SmsSender {
  sendOtp(mobile: string, code: string): Promise<void>;
  sendOrderPlaced?(data: OrderPlacedNotification): Promise<void>;
  sendOrderPaid?(data: OrderPaidNotification): Promise<void>;
  sendOrderShipped?(data: OrderShippedNotification): Promise<void>;
  sendOrderCancelled?(data: OrderCancelledNotification): Promise<void>;
  sendOrderSuspended?(data: OrderSuspendedNotification): Promise<void>;
}

export class ConsoleSmsSender implements SmsSender {
  async sendOtp(mobile: string, code: string): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(`[sms:otp] to ${mobile}: کد ورود از دست: ${code} (معتبر تا ۲ دقیقه)`);
  }

  async sendOrderPlaced(data: OrderPlacedNotification): Promise<void> {
    const paymentDesc = data.paymentMethod === "card_to_card" ? " (کارت‌به‌کارت)" : "";
    // eslint-disable-next-line no-console
    console.log(
      `[sms:order_placed] to ${data.mobile}: مشتری گرامی ${data.recipientName}، سفارش شما با شماره ${data.orderNumber} به مبلغ ${data.totalToman.toLocaleString("fa-IR")} تومان با موفقیت ثبت شد${paymentDesc}. جزئیات در از دست: azdast.ir`
    );
  }

  async sendOrderPaid(data: OrderPaidNotification): Promise<void> {
    const refDesc = data.refId ? ` (کد پیگیری: ${data.refId})` : "";
    // eslint-disable-next-line no-console
    console.log(
      `[sms:order_paid] to ${data.mobile}: مشتری گرامی ${data.recipientName}، پرداخت و سفارش شما با شماره ${data.orderNumber} به مبلغ ${data.amountToman.toLocaleString("fa-IR")} تومان تایید شد${refDesc} و جهت آماده‌سازی به واحد انبار ارسال گردید. از دست: azdast.ir`
    );
  }

  async sendOrderShipped(data: OrderShippedNotification): Promise<void> {
    const trackingDesc = data.trackingCode ? ` با کد رهگیری ${data.trackingCode}` : "";
    // eslint-disable-next-line no-console
    console.log(
      `[sms:order_shipped] to ${data.mobile}: مشتری گرامی ${data.recipientName}، سفارش ${data.orderNumber} با ${data.shippingMethodTitle} ارسال شد${trackingDesc}. از دست: azdast.ir`
    );
  }

  async sendOrderCancelled(data: OrderCancelledNotification): Promise<void> {
    const reasonDesc = data.reason ? ` علت: ${data.reason}` : "";
    // eslint-disable-next-line no-console
    console.log(
      `[sms:order_cancelled] to ${data.mobile}: سفارش شما به شماره ${data.orderNumber} لغو شد.${reasonDesc} پشتیبانی از دست: ۰۹۹۱۷۵۴۰۳۵۰`
    );
  }

  async sendOrderSuspended(data: OrderSuspendedNotification): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(
      `[sms:order_suspended] to ${data.mobile}: مشتری گرامی ${data.recipientName}، سفارش ${data.orderNumber} به علت ${data.reason} تعلیق گردید. از دست: azdast.ir`
    );
  }
}

export interface KavenegarConfig {
  orderPlacedTemplate?: string | undefined;
  orderPaidTemplate?: string | undefined;
  orderShippedTemplate?: string | undefined;
  orderCancelledTemplate?: string | undefined;
  orderSuspendedTemplate?: string | undefined;
  sender?: string | undefined;
}

export class KavenegarSmsSender implements SmsSender {
  constructor(
    readonly apiKey: string,
    readonly template: string,
    readonly config: KavenegarConfig = {},
  ) {}

  private async sendLookup(
    mobile: string,
    template: string,
    tokens: { token: string; token2?: string; token3?: string },
  ): Promise<void> {
    const url = `https://api.kavenegar.com/v1/${this.apiKey}/verify/lookup.json`;
    const params = new URLSearchParams({
      receptor: mobile,
      template,
      token: tokens.token,
    });
    if (tokens.token2) params.set("token2", tokens.token2);
    if (tokens.token3) params.set("token3", tokens.token3);

    const response = await fetch(`${url}?${params.toString()}`, { method: "POST" });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Kavenegar OTP/Pattern send failed: ${response.status} ${body}`);
    }
  }

  private async sendSimpleSms(mobile: string, message: string): Promise<void> {
    const url = `https://api.kavenegar.com/v1/${this.apiKey}/sms/send.json`;
    const params = new URLSearchParams({
      receptor: mobile,
      message,
    });
    if (this.config.sender) params.set("sender", this.config.sender);

    const response = await fetch(`${url}?${params.toString()}`, { method: "POST" });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Kavenegar SMS send failed: ${response.status} ${body}`);
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    await this.sendLookup(mobile, this.template, { token: code });
  }

  async sendOrderPlaced(data: OrderPlacedNotification): Promise<void> {
    if (this.config.orderPlacedTemplate) {
      await this.sendLookup(data.mobile, this.config.orderPlacedTemplate, {
        token: data.orderNumber,
        token2: String(data.totalToman),
        token3: data.recipientName.replace(/\s+/g, "-"),
      });
      return;
    }
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش شما با شماره ${data.orderNumber} به مبلغ ${data.totalToman.toLocaleString("fa-IR")} تومان ثبت شد.\nپیگیری: azdast.ir`;
    await this.sendSimpleSms(data.mobile, text);
  }

  async sendOrderPaid(data: OrderPaidNotification): Promise<void> {
    if (this.config.orderPaidTemplate) {
      await this.sendLookup(data.mobile, this.config.orderPaidTemplate, {
        token: data.orderNumber,
        token2: String(data.amountToman),
        token3: (data.refId || "موفق").replace(/\s+/g, "-"),
      });
      return;
    }
    const ref = data.refId ? `\nکد پیگیری: ${data.refId}` : "";
    const text = `از دست\nمشتری گرامی ${data.recipientName}، پرداخت سفارش ${data.orderNumber} به مبلغ ${data.amountToman.toLocaleString("fa-IR")} تومان تایید شد${ref} و وارد مرحله بسته‌بندی شد.\nazdast.ir`;
    await this.sendSimpleSms(data.mobile, text);
  }

  async sendOrderShipped(data: OrderShippedNotification): Promise<void> {
    if (this.config.orderShippedTemplate) {
      await this.sendLookup(data.mobile, this.config.orderShippedTemplate, {
        token: data.orderNumber,
        token2: (data.trackingCode || "-").replace(/\s+/g, "-"),
        token3: data.shippingMethodTitle.replace(/\s+/g, "-"),
      });
      return;
    }
    const tracking = data.trackingCode ? `\nکد رهگیری: ${data.trackingCode}` : "";
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش ${data.orderNumber} با ${data.shippingMethodTitle} ارسال شد.${tracking}\nazdast.ir`;
    await this.sendSimpleSms(data.mobile, text);
  }

  async sendOrderCancelled(data: OrderCancelledNotification): Promise<void> {
    if (this.config.orderCancelledTemplate) {
      await this.sendLookup(data.mobile, this.config.orderCancelledTemplate, {
        token: data.orderNumber,
        token2: (data.reason || "لغو").replace(/\s+/g, "-"),
      });
      return;
    }
    const reason = data.reason ? `\nعلت: ${data.reason}` : "";
    const text = `از دست\nسفارش شما با شماره ${data.orderNumber} لغو گردید.${reason}\nپشتیبانی: ۰۹۹۱۷۵۴۰۳۵۰`;
    await this.sendSimpleSms(data.mobile, text);
  }

  async sendOrderSuspended(data: OrderSuspendedNotification): Promise<void> {
    if (this.config.orderSuspendedTemplate) {
      await this.sendLookup(data.mobile, this.config.orderSuspendedTemplate, {
        token: data.recipientName.replace(/\s+/g, "-"),
        token2: data.orderNumber,
        token3: data.reason.replace(/\s+/g, "-"),
      });
      return;
    }
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش شما با شماره ${data.orderNumber} به علت ${data.reason} تعلیق شده است. لطفا جهت پیگیری به بخش سفارشات خود مراجعه نمایید.\nazdast.ir`;
    await this.sendSimpleSms(data.mobile, text);
  }
}

export const MELIPAYAMAK_ERROR_MESSAGES: Record<number, string> = {
  0: "نام کاربری یا رمز عبور اشتباه می باشد.",
  2: "اعتبار کافی نمی باشد.",
  3: "محدودیت در ارسال روزانه.",
  4: "محدودیت در حجم ارسال.",
  5: "شماره فرستنده معتبر نمی باشد.",
  6: "سامانه در حال بروزرسانی می باشد.",
  7: "متن حاوی کلمه فیلتر شده می باشد.",
  9: "ارسال از خطوط عمومی از طریق وب سرویس امکان پذیر نمی باشد.",
  10: "کاربر مورد نظر فعال نمی باشد.",
  11: "ارسال نشده.",
  12: "مدارک کاربر کامل نمی باشد.",
  14: "متن حاوی لینک می باشد.",
  15: "ارسال به بیش از ۱ شماره همراه بدون درج لغو۱۱ ممکن نیست.",
  16: "شماره گیرنده ای یافت نشد.",
  17: "متن پیامک خالی می باشد.",
  18: "شماره گیرنده نامعتبر است.",
  35: "شماره در لیست سیاه مخابرات می‌باشد.",
  [-1]: "دسترسی برای استفاده از این وبسرویس غیرفعال است. با پشتیبانی تماس بگیرید.",
  [-2]: "محدودیت تعداد شماره، محدودیت هربار ارسال یک شماره موبایل می‌باشد.",
  [-3]: "خط ارسالی در سیستم تعریف نشده است، با پشتیبانی سامانه تماس بگیرید.",
  [-4]: "کد متن ارسالی صحیح نمی‌باشد و یا توسط مدیر سامانه تأیید نشده است.",
  [-5]: "متن ارسالی باتوجه به متغیرهای مشخص شده در متن پیشفرض همخوانی ندارد.",
  [-6]: "خطای داخلی رخ داده است با پشتیبانی تماس بگیرید.",
  [-7]: "خطایی در شماره فرستنده رخ داده است با پشتیبانی تماس بگیرید.",
  [-10]: "در میان متغیرهای ارسالی، لینک وجود دارد.",
};

export interface MelipayamakExtraConfig {
  orderPlacedBodyId?: number | string | undefined;
  orderPaidBodyId?: number | string | undefined;
  orderShippedBodyId?: number | string | undefined;
  orderCancelledBodyId?: number | string | undefined;
  orderSuspendedBodyId?: number | string | undefined;
  fromNumber?: string | undefined;
}

export class MelipayamakSmsSender implements SmsSender {
  readonly endpoint: string;

  constructor(
    readonly username: string,
    private readonly password: string,
    readonly bodyId: number | string,
    endpoint = "https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber",
    readonly extraConfig: MelipayamakExtraConfig = {},
  ) {
    this.endpoint = endpoint;
  }

  private async sendPattern(mobile: string, bodyId: number | string, textArgs: string): Promise<void> {
    const params = new URLSearchParams({
      username: this.username,
      password: this.password,
      apiKey: this.password,
      text: textArgs,
      to: mobile,
      bodyId: String(bodyId),
    });

    const response = await fetch(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      },
      body: params.toString(),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Melipayamak Pattern send failed: HTTP ${response.status} ${body}`);
    }

    const data = (await response.json().catch(() => null)) as {
      Value?: string | number;
      RetStatus?: number | string;
      StrRetStatus?: string;
    } | null;

    if (!data) {
      throw new Error("Melipayamak returned an invalid JSON response");
    }

    const retStatus = typeof data.RetStatus === "number" ? data.RetStatus : Number(data.RetStatus);
    const valueNum = Number(data.Value);

    const isErrorCode = !Number.isNaN(valueNum) && (valueNum in MELIPAYAMAK_ERROR_MESSAGES || valueNum <= 35);
    const isErrorStatus = retStatus !== 1;

    if (isErrorStatus || isErrorCode) {
      const errorCode = isErrorCode ? valueNum : retStatus;
      const desc =
        MELIPAYAMAK_ERROR_MESSAGES[errorCode] ||
        data.StrRetStatus ||
        `کد خطای ${errorCode}`;
      throw new Error(`Melipayamak Pattern send failed (${errorCode}): ${desc}`);
    }
  }

  private async sendPlainSms(mobile: string, text: string): Promise<void> {
    const url = "https://rest.payamak-panel.com/api/SendSMS/SendSMS";
    const from = this.extraConfig.fromNumber || "50004";
    const params = new URLSearchParams({
      username: this.username,
      password: this.password,
      apiKey: this.password,
      to: mobile,
      from,
      text,
      isflash: "false",
    });

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      },
      body: params.toString(),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Melipayamak Plain SMS send failed: HTTP ${response.status} ${body}`);
    }

    const data = (await response.json().catch(() => null)) as {
      Value?: string | number;
      RetStatus?: number | string;
      StrRetStatus?: string;
    } | null;

    if (!data) {
      throw new Error("Melipayamak returned an invalid JSON response");
    }

    const valueNum = Number(data.Value);
    if (!Number.isNaN(valueNum) && (valueNum in MELIPAYAMAK_ERROR_MESSAGES || valueNum <= 35)) {
      const desc = MELIPAYAMAK_ERROR_MESSAGES[valueNum] || data.StrRetStatus || `کد خطای ${valueNum}`;
      throw new Error(`Melipayamak Plain SMS send failed (${valueNum}): ${desc}`);
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    await this.sendPattern(mobile, this.bodyId, code);
  }

  async sendOrderPlaced(data: OrderPlacedNotification): Promise<void> {
    const bodyId = this.extraConfig.orderPlacedBodyId;
    if (bodyId) {
      // In Melipayamak BaseServiceNumber, variables are separated by semicolon
      const text = `${data.recipientName};${data.orderNumber};${data.totalToman.toLocaleString("fa-IR")}`;
      await this.sendPattern(data.mobile, bodyId, text);
      return;
    }
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش شما به شماره ${data.orderNumber} با موفقیت ثبت شد.\nمبلغ: ${data.totalToman.toLocaleString("fa-IR")} تومان\nجزئیات: azdast.ir`;
    await this.sendPlainSms(data.mobile, text);
  }

  async sendOrderPaid(data: OrderPaidNotification): Promise<void> {
    const bodyId = this.extraConfig.orderPaidBodyId;
    if (bodyId) {
      // In Melipayamak pattern 566516: {0} recipientName, {1} orderNumber, {2} refId
      const text = `${data.recipientName};${data.orderNumber};${data.refId || "موفق"}`;
      await this.sendPattern(data.mobile, bodyId, text);
      return;
    }
    const ref = data.refId ? `\nکد پیگیری: ${data.refId}` : "";
    const text = `از دست\nمشتری گرامی ${data.recipientName}، پرداخت و سفارش شما با شماره ${data.orderNumber} تایید شد${ref} و وارد مرحله بسته‌بندی شد.\nazdast.ir`;
    await this.sendPlainSms(data.mobile, text);
  }

  async sendOrderShipped(data: OrderShippedNotification): Promise<void> {
    const bodyId = this.extraConfig.orderShippedBodyId;
    if (bodyId) {
      // In Melipayamak pattern 566517: {0} recipientName, {1} orderNumber, {2} shippingMethod, {3} trackingCode
      const text = `${data.recipientName};${data.orderNumber};${data.shippingMethodTitle};${data.trackingCode || "-"}`;
      await this.sendPattern(data.mobile, bodyId, text);
      return;
    }
    const tracking = data.trackingCode ? `\nکد رهگیری: ${data.trackingCode}` : "";
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش ${data.orderNumber} با ${data.shippingMethodTitle} ارسال شد.${tracking}\nazdast.ir`;
    await this.sendPlainSms(data.mobile, text);
  }

  async sendOrderCancelled(data: OrderCancelledNotification): Promise<void> {
    const bodyId = this.extraConfig.orderCancelledBodyId;
    if (bodyId) {
      // In Melipayamak pattern 566518: {0} recipientName, {1} orderNumber
      const text = `${data.recipientName};${data.orderNumber}`;
      await this.sendPattern(data.mobile, bodyId, text);
      return;
    }
    const reason = data.reason ? `\nعلت: ${data.reason}` : "";
    const text = `از دست\nسفارش شما با شماره ${data.orderNumber} لغو گردید.${reason}\nپشتیبانی: ۰۹۹۱۷۵۴۰۳۵۰`;
    await this.sendPlainSms(data.mobile, text);
  }

  async sendOrderSuspended(data: OrderSuspendedNotification): Promise<void> {
    const bodyId = this.extraConfig.orderSuspendedBodyId;
    if (bodyId) {
      // In Melipayamak pattern 566519: {0} recipientName, {1} orderNumber, {2} reason
      const text = `${data.recipientName};${data.orderNumber};${data.reason}`;
      await this.sendPattern(data.mobile, bodyId, text);
      return;
    }
    const text = `از دست\nمشتری گرامی ${data.recipientName}، سفارش شما با شماره ${data.orderNumber} به علت ${data.reason} تعلیق شده است. لطفا برای بررسی و تکمیل سفارش به بخش سفارشات خود مراجعه فرمایید.\nazdast.ir`;
    await this.sendPlainSms(data.mobile, text);
  }
}

export class FallbackSmsSender implements SmsSender {
  constructor(
    readonly primary: SmsSender,
    readonly fallback: SmsSender,
    private readonly logger: (message: string, error?: unknown) => void = (msg, err) => {
      // eslint-disable-next-line no-console
      console.warn(msg, err);
    },
  ) {}

  private async dispatch(actionName: string, mobile: string, fn: (sender: SmsSender) => Promise<void>): Promise<void> {
    try {
      await fn(this.primary);
    } catch (primaryError) {
      this.logger(
        `[sms:fallback:${actionName}] Primary SMS provider failed for ${mobile}. Attempting fallback provider...`,
        primaryError,
      );
      try {
        await fn(this.fallback);
      } catch (fallbackError) {
        throw new Error(
          `Both primary and fallback SMS providers failed for ${actionName}. Primary: ${
            primaryError instanceof Error ? primaryError.message : String(primaryError)
          }; Fallback: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`,
        );
      }
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    await this.dispatch("sendOtp", mobile, (s) => s.sendOtp(mobile, code));
  }

  async sendOrderPlaced(data: OrderPlacedNotification): Promise<void> {
    await this.dispatch("sendOrderPlaced", data.mobile, (s) => (s.sendOrderPlaced ? s.sendOrderPlaced(data) : Promise.resolve()));
  }

  async sendOrderPaid(data: OrderPaidNotification): Promise<void> {
    await this.dispatch("sendOrderPaid", data.mobile, (s) => (s.sendOrderPaid ? s.sendOrderPaid(data) : Promise.resolve()));
  }

  async sendOrderShipped(data: OrderShippedNotification): Promise<void> {
    await this.dispatch("sendOrderShipped", data.mobile, (s) => (s.sendOrderShipped ? s.sendOrderShipped(data) : Promise.resolve()));
  }

  async sendOrderCancelled(data: OrderCancelledNotification): Promise<void> {
    await this.dispatch("sendOrderCancelled", data.mobile, (s) => (s.sendOrderCancelled ? s.sendOrderCancelled(data) : Promise.resolve()));
  }

  async sendOrderSuspended(data: OrderSuspendedNotification): Promise<void> {
    await this.dispatch("sendOrderSuspended", data.mobile, (s) => (s.sendOrderSuspended ? s.sendOrderSuspended(data) : Promise.resolve()));
  }
}

export function defaultSmsSender(): SmsSender {
  const meliUser = process.env.MELIPAYAMAK_USERNAME;
  const meliPass = process.env.MELIPAYAMAK_API_KEY || process.env.MELIPAYAMAK_PASSWORD;
  const meliBodyId = process.env.MELIPAYAMAK_BODY_ID;
  const meliEndpoint = process.env.MELIPAYAMAK_ENDPOINT;

  const meliExtra: MelipayamakExtraConfig = {
    orderPlacedBodyId: process.env.MELIPAYAMAK_ORDER_PLACED_BODY_ID,
    orderPaidBodyId: process.env.MELIPAYAMAK_ORDER_PAID_BODY_ID,
    orderShippedBodyId: process.env.MELIPAYAMAK_ORDER_SHIPPED_BODY_ID,
    orderCancelledBodyId: process.env.MELIPAYAMAK_ORDER_CANCELLED_BODY_ID,
    orderSuspendedBodyId: process.env.MELIPAYAMAK_ORDER_SUSPENDED_BODY_ID,
    fromNumber: process.env.MELIPAYAMAK_FROM_NUMBER,
  };

  const kavenegarApiKey = process.env.KAVENEGAR_API_KEY;
  const kavenegarTemplate = process.env.KAVENEGAR_OTP_TEMPLATE ?? "irice-otp";
  const kavenegarConfig: KavenegarConfig = {
    orderPlacedTemplate: process.env.KAVENEGAR_ORDER_PLACED_TEMPLATE,
    orderPaidTemplate: process.env.KAVENEGAR_ORDER_PAID_TEMPLATE,
    orderShippedTemplate: process.env.KAVENEGAR_ORDER_SHIPPED_TEMPLATE,
    orderCancelledTemplate: process.env.KAVENEGAR_ORDER_CANCELLED_TEMPLATE,
    orderSuspendedTemplate: process.env.KAVENEGAR_ORDER_SUSPENDED_TEMPLATE,
    sender: process.env.KAVENEGAR_SENDER,
  };

  const melipayamakSender =
    meliUser && meliPass && meliBodyId
      ? new MelipayamakSmsSender(meliUser, meliPass, meliBodyId, meliEndpoint || undefined, meliExtra)
      : null;

  const kavenegarSender = kavenegarApiKey
    ? new KavenegarSmsSender(kavenegarApiKey, kavenegarTemplate, kavenegarConfig)
    : null;

  if (melipayamakSender && kavenegarSender) {
    return new FallbackSmsSender(melipayamakSender, kavenegarSender);
  }

  if (melipayamakSender) {
    return melipayamakSender;
  }

  if (kavenegarSender) {
    return kavenegarSender;
  }

  return new ConsoleSmsSender();
}

/** Safe, non-blocking notification helpers for order lifecycle events */

export async function notifyOrderPlaced(data: OrderPlacedNotification): Promise<void> {
  try {
    const sender = defaultSmsSender();
    if (sender.sendOrderPlaced) await sender.sendOrderPlaced(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[sms:order_placed:failed]", err);
  }
}

export async function notifyOrderPaid(data: OrderPaidNotification): Promise<void> {
  try {
    const sender = defaultSmsSender();
    if (sender.sendOrderPaid) await sender.sendOrderPaid(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[sms:order_paid:failed]", err);
  }
}

export async function notifyOrderShipped(data: OrderShippedNotification): Promise<void> {
  try {
    const sender = defaultSmsSender();
    if (sender.sendOrderShipped) await sender.sendOrderShipped(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[sms:order_shipped:failed]", err);
  }
}

export async function notifyOrderCancelled(data: OrderCancelledNotification): Promise<void> {
  try {
    const sender = defaultSmsSender();
    if (sender.sendOrderCancelled) await sender.sendOrderCancelled(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[sms:order_cancelled:failed]", err);
  }
}

export async function notifyOrderSuspended(data: OrderSuspendedNotification): Promise<void> {
  try {
    const sender = defaultSmsSender();
    if (sender.sendOrderSuspended) await sender.sendOrderSuspended(data);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("[sms:order_suspended:failed]", err);
  }
}
