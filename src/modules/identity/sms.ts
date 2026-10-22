/**
 * SMS delivery for OTP codes.
 *
 * `ConsoleSmsSender` is the default: it logs the message server-side, which
 * is where a developer without a configured provider reads a code from.
 * `MelipayamakSmsSender` is the primary production adapter (service line /
 * pattern-based BaseServiceNumber to bypass telecommunications blacklists).
 * `KavenegarSmsSender` acts as the backup/fallback adapter.
 * `FallbackSmsSender` wraps a primary and fallback sender, catching any
 * failure on primary and transparently attempting fallback delivery.
 *
 * Outbound network to providers is not reachable from this build/dev
 * environment (egress is proxied and scoped), so adapters are verified by
 * unit tests against mocked fetch, not live sends.
 */

export interface SmsSender {
  sendOtp(mobile: string, code: string): Promise<void>;
}

export class ConsoleSmsSender implements SmsSender {
  async sendOtp(mobile: string, code: string): Promise<void> {
    // eslint-disable-next-line no-console -- this IS the delivery channel in dev.
    console.log(`[sms:otp] to ${mobile}: کد ورود از دست: ${code} (معتبر تا ۲ دقیقه)`);
  }
}

export class KavenegarSmsSender implements SmsSender {
  constructor(
    readonly apiKey: string,
    readonly template: string,
  ) {}

  async sendOtp(mobile: string, code: string): Promise<void> {
    const url = `https://api.kavenegar.com/v1/${this.apiKey}/verify/lookup.json`;
    const params = new URLSearchParams({ receptor: mobile, token: code, template: this.template });
    const response = await fetch(`${url}?${params.toString()}`, { method: "POST" });
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Kavenegar OTP send failed: ${response.status} ${body}`);
    }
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

export class MelipayamakSmsSender implements SmsSender {
  readonly endpoint: string;

  constructor(
    readonly username: string,
    private readonly password: string,
    readonly bodyId: number | string,
    endpoint = "https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber",
  ) {
    this.endpoint = endpoint;
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    const params = new URLSearchParams({
      username: this.username,
      password: this.password,
      text: code,
      to: mobile,
      bodyId: String(this.bodyId),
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
      throw new Error(`Melipayamak OTP send failed: HTTP ${response.status} ${body}`);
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
      throw new Error(`Melipayamak OTP send failed (${errorCode}): ${desc}`);
    }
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

  async sendOtp(mobile: string, code: string): Promise<void> {
    try {
      await this.primary.sendOtp(mobile, code);
    } catch (primaryError) {
      this.logger(
        `[sms:fallback] Primary SMS provider failed for ${mobile}. Attempting fallback provider...`,
        primaryError,
      );
      try {
        await this.fallback.sendOtp(mobile, code);
      } catch (fallbackError) {
        throw new Error(
          `Both primary and fallback SMS providers failed. Primary: ${
            primaryError instanceof Error ? primaryError.message : String(primaryError)
          }; Fallback: ${fallbackError instanceof Error ? fallbackError.message : String(fallbackError)}`,
        );
      }
    }
  }
}

export function defaultSmsSender(): SmsSender {
  const meliUser = process.env.MELIPAYAMAK_USERNAME;
  const meliPass = process.env.MELIPAYAMAK_PASSWORD;
  const meliBodyId = process.env.MELIPAYAMAK_BODY_ID;
  const meliEndpoint = process.env.MELIPAYAMAK_ENDPOINT;

  const kavenegarApiKey = process.env.KAVENEGAR_API_KEY;
  const kavenegarTemplate = process.env.KAVENEGAR_OTP_TEMPLATE ?? "irice-otp";

  const melipayamakSender =
    meliUser && meliPass && meliBodyId
      ? new MelipayamakSmsSender(meliUser, meliPass, meliBodyId, meliEndpoint || undefined)
      : null;

  const kavenegarSender = kavenegarApiKey
    ? new KavenegarSmsSender(kavenegarApiKey, kavenegarTemplate)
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
