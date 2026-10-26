/** Gateway callbacks are untrusted hints; only server verification settles an order. */
import { NextResponse } from "next/server";
import { loadEnv } from "../../../globals/config";
import { verifyPayment } from "../../../modules/checkout/checkout";

const FIELD_LIMITS = {
  Authority: 512, authority: 512, ticket: 512, trackingCode: 128,
  providerId: 128, orderId: 36, type: 2, amount: 16, gateway: 16,
} as const;
type Field = keyof typeof FIELD_LIMITS;
type CallbackFields = Partial<Record<Field, string>>;
const FIELDS = Object.keys(FIELD_LIMITS) as Field[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIGIPAY_TYPES = new Set(["0", "11", "5", "13", "24"]);
const MAX_BODY_BYTES = 16 * 1024;

function scalar(field: Field, value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  // JSON examples use a numeric amount/type. Identifiers remain strings so
  // long gateway references cannot silently lose integer precision.
  if (typeof value === "number" && (field === "amount" || field === "type") && Number.isSafeInteger(value)) value = String(value);
  if (typeof value !== "string") throw new Error("invalid callback field");
  const text = value.trim();
  if (text.length > FIELD_LIMITS[field] || /[\u0000-\u001f\u007f]/.test(text)) throw new Error("invalid callback field");
  return text || undefined;
}

function merge(fields: CallbackFields, field: Field, values: unknown[]): void {
  if (values.length > 1) throw new Error("duplicate callback field");
  const value = scalar(field, values[0]);
  if (value === undefined) return;
  if (fields[field] !== undefined && fields[field] !== value) throw new Error("conflicting callback field");
  fields[field] = value;
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("callback body too large");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.length; }
  return body;
}

async function parseFields(request: Request, url: URL): Promise<CallbackFields> {
  const fields: CallbackFields = {};
  for (const field of FIELDS) merge(fields, field, url.searchParams.getAll(field));
  if (request.method !== "POST") return fields;

  const bytes = await boundedBody(request);
  if (bytes.length === 0) return fields;
  const contentType = request.headers.get("content-type") ?? "";
  const mediaType = contentType.toLowerCase();
  if (mediaType.includes("application/json")) {
    const json: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("invalid callback body");
    for (const field of FIELDS) merge(fields, field, [(json as Record<string, unknown>)[field]]);
  } else if (mediaType.includes("application/x-www-form-urlencoded") || mediaType.includes("multipart/form-data")) {
    const form = await new Response(bytes.slice().buffer, { headers: { "content-type": contentType } }).formData();
    for (const field of FIELDS) merge(fields, field, form.getAll(field));
  } else {
    throw new Error("unsupported callback body");
  }
  return fields;
}

function redirectTo(path: string, siteUrl: string): NextResponse {
  // A POST callback must become a GET of the order page, rather than replaying
  // DigiPay's form body to a route that has no POST handler.
  return NextResponse.redirect(new URL(path, siteUrl), { status: 303, headers: { "Cache-Control": "no-store" } });
}

async function handlePaymentCallback(request: Request): Promise<NextResponse> {
  const { SITE_URL: siteUrl } = loadEnv();
  const url = new URL(request.url);
  let fields: CallbackFields | undefined;
  try {
    fields = await parseFields(request, url);
    if (fields.orderId !== undefined && !UUID.test(fields.orderId)) throw new Error("invalid order reference");
    const digipay = fields.gateway === "digipay" || fields.providerId !== undefined || fields.trackingCode !== undefined;
    if (digipay && (!fields.providerId || !fields.trackingCode || !fields.type || !DIGIPAY_TYPES.has(fields.type)
      || !fields.amount || !/^\d+$/.test(fields.amount) || !Number.isSafeInteger(Number(fields.amount)) || Number(fields.amount) <= 0)) {
      throw new Error("incomplete DigiPay callback");
    }

    // DigiPay's ticket is a browser redirect token, not our saved transaction
    // reference. providerId identifies the exact pre-created payment attempt.
    const lookupKey = fields.providerId || fields.Authority || fields.authority;
    if (!lookupKey) return redirectTo("/cart", siteUrl);
    const result = await verifyPayment(lookupKey, siteUrl, undefined, {
      trackingCode: fields.trackingCode, providerId: fields.providerId,
      type: fields.type, orderId: fields.orderId, amount: fields.amount,
    });

    const params = new URLSearchParams();
    if (result.success && result.reward) {
      params.set("pointsEarned", String(result.reward.pointsEarned));
      if (result.reward.newBadges.length > 0) params.set("newBadges", result.reward.newBadges.map((badge) => badge.code).join(","));
    }
    const query = params.toString();
    return redirectTo(`/orders/${encodeURIComponent(result.orderId)}${query ? `?${query}` : ""}`, siteUrl);
  } catch {
    // A failed/malformed verification is not evidence of a declined payment.
    // Keep its ledger untouched and show a recoverable message. Order pages
    // still require the customer's own authenticated session.
    const queryOrderIds = url.searchParams.getAll("orderId");
    const orderId = fields?.orderId ?? (queryOrderIds.length === 1 ? queryOrderIds[0] : undefined);
    return redirectTo(orderId && UUID.test(orderId)
      ? `/orders/${orderId}?payment=verification_failed`
      : "/checkout?payment=verification_failed", siteUrl);
  }
}

export async function GET(request: Request): Promise<NextResponse> { return handlePaymentCallback(request); }
export async function POST(request: Request): Promise<NextResponse> { return handlePaymentCallback(request); }
