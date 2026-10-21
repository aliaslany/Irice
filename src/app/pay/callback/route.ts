/**
 * Payment gateway callback route — handles redirects from ZarinPal, DigiPay, and the fake gateway.
 * Supports both GET and POST callbacks (DigiPay may post form-data or redirect with query params).
 */
import { NextResponse } from "next/server";
import { loadEnv } from "../../../globals/config";
import { verifyPayment } from "../../../modules/checkout/checkout";

async function handlePaymentCallback(request: Request): Promise<NextResponse> {
  const env = loadEnv();
  const url = new URL(request.url);

  let authority =
    url.searchParams.get("Authority") ||
    url.searchParams.get("authority") ||
    url.searchParams.get("ticket") ||
    "";
  let trackingCode = url.searchParams.get("trackingCode") || undefined;
  let providerId = url.searchParams.get("providerId") || undefined;
  let orderId = url.searchParams.get("orderId") || undefined;
  let type = url.searchParams.get("type") || undefined;

  if (request.method === "POST") {
    try {
      const contentType = request.headers.get("content-type") || "";
      if (
        contentType.includes("application/x-www-form-urlencoded") ||
        contentType.includes("multipart/form-data")
      ) {
        const formData = await request.formData();
        trackingCode = (formData.get("trackingCode") as string) || trackingCode;
        providerId = (formData.get("providerId") as string) || providerId;
        orderId = (formData.get("orderId") as string) || orderId;
        type = (formData.get("type") as string) || type;
        authority =
          (formData.get("Authority") as string) ||
          (formData.get("authority") as string) ||
          (formData.get("ticket") as string) ||
          authority;
      } else if (contentType.includes("application/json")) {
        const json = (await request.json()) as Record<string, unknown>;
        trackingCode = (json.trackingCode as string) || trackingCode;
        providerId = (json.providerId as string) || providerId;
        orderId = (json.orderId as string) || orderId;
        type = (json.type as string) || type;
        authority =
          (json.Authority as string) ||
          (json.authority as string) ||
          (json.ticket as string) ||
          authority;
      }
    } catch {
      // Continue with whatever was present in URL query parameters
    }
  }

  const lookupKey = authority || providerId || trackingCode;
  if (!lookupKey && !orderId) {
    return NextResponse.redirect(new URL("/cart", env.SITE_URL));
  }

  const result = await verifyPayment(lookupKey || "", env.SITE_URL, undefined, {
    trackingCode,
    providerId,
    type,
    orderId,
  });

  const params = new URLSearchParams();
  if (result.reward) {
    params.set("pointsEarned", String(result.reward.pointsEarned));
    if (result.reward.newBadges.length > 0) {
      params.set("newBadges", result.reward.newBadges.map((b) => b.code).join(","));
    }
  }
  const query = params.toString();
  return NextResponse.redirect(
    new URL(`/orders/${result.orderId}${query ? `?${query}` : ""}`, env.SITE_URL),
  );
}

export async function GET(request: Request): Promise<NextResponse> {
  return handlePaymentCallback(request);
}

export async function POST(request: Request): Promise<NextResponse> {
  return handlePaymentCallback(request);
}
