import { timingSafeEqual } from "node:crypto";
import { loadEnv } from "../../../../globals/config";
import { ingestInboundEmail } from "../../../../modules/mail/service";
import { inboundWebhookSchema, parseJsonWithLimit } from "../../../../modules/mail/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function verifyBearerSecret(authHeader: string | null, expectedSecret: string | undefined): boolean {
  if (!expectedSecret || !authHeader || !authHeader.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authHeader.slice("Bearer ".length).trim(), "utf8");
  const expected = Buffer.from(expectedSecret, "utf8");
  if (supplied.length !== expected.length) return false;
  return timingSafeEqual(supplied, expected);
}

/**
 * Webhook endpoint for Postfix pipe script or Cloudflare Email Routing Worker
 * to push inbound @azdast.ir emails directly into admin_mailboxes / mail_messages.
 */
export async function POST(request: Request): Promise<Response> {
  const env = loadEnv();
  if (!verifyBearerSecret(request.headers.get("authorization"), env.MAIL_INBOUND_SECRET)) {
    return Response.json({ error: { code: "UNAUTHENTICATED", message: "Unauthorized" } }, { status: 401 });
  }
  try {
    const body = await parseJsonWithLimit(request, inboundWebhookSchema, 1024 * 1024);
    const result = await ingestInboundEmail(body);
    return Response.json({ ok: true, ...result }, { status: result.delivered ? 201 : 202 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Invalid payload";
    return Response.json({ error: { code: "VALIDATION", message: msg } }, { status: 422 });
  }
}
