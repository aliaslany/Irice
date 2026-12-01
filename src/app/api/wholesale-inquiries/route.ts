import { NextRequest, NextResponse } from "next/server";
import { DomainError } from "../../../globals/errors";
import { extractClientIp, InvalidJsonBodyError, PayloadTooLargeError, readJsonWithLimit } from "../../../globals/http";
import { submitWholesaleInquiry } from "../../../modules/wholesale/service";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 8;
const MAX_BODY_BYTES = 16 * 1024;
const recentSubmissions = new Map<string, number[]>();

function clientKey(request: NextRequest): string {
  return extractClientIp(request.headers) ?? "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (recentSubmissions.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (hits.length >= RATE_MAX_REQUESTS) {
    recentSubmissions.set(ip, hits);
    return true;
  }
  hits.push(now);
  recentSubmissions.set(ip, hits);
  if (recentSubmissions.size > 2000) {
    for (const [key, timestamps] of recentSubmissions) {
      if (timestamps.every((ts) => now - ts >= RATE_WINDOW_MS)) {
        recentSubmissions.delete(key);
      }
    }
  }
  return false;
}

export async function POST(request: NextRequest) {
  const ip = clientKey(request);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { ok: false, message: "تعداد درخواست‌های شما در دقایق اخیر زیاد بوده است. لطفاً کمی بعد تلاش کنید یا در تلگرام پیام دهید." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await readJsonWithLimit(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json({ ok: false, message: "حجم درخواست بیش از حد مجاز است." }, { status: 413 });
    }
    if (error instanceof InvalidJsonBodyError) {
      return NextResponse.json({ ok: false, message: "بدنه درخواست نامعتبر است." }, { status: 400 });
    }
    return NextResponse.json({ ok: false, message: "بدنه درخواست نامعتبر است." }, { status: 400 });
  }

  try {
    const { inquiry, telegram } = await submitWholesaleInquiry(body);
    return NextResponse.json(
      {
        ok: true,
        id: inquiry.id,
        referenceCode: inquiry.id.slice(0, 8).toUpperCase(),
        telegramAppUrl: telegram.appUrl,
        telegramWebUrl: telegram.webUrl,
        message: "درخواست خرید عمده شما با موفقیت ثبت شد. همکاران واحد فروش عمده در اسرع وقت با شما تماس می‌گیرند.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof DomainError && error.code === "VALIDATION") {
      return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { ok: false, message: "خطایی در ثبت درخواست رخ داد. لطفاً از طریق تماس یا تلگرام اقدام کنید." },
      { status: 500 },
    );
  }
}
