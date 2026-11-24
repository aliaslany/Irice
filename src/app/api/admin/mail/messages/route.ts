import { requireAdminPermission } from "../../../../lib/admin";
import { DomainError } from "../../../../../globals/errors";
import { authError, authJson, requireSameOrigin } from "../../auth-http";
import { listMailboxMessages, sendCorporateEmail, type MailFolder } from "../../../../../modules/mail/service";
import { parseJsonWithLimit, sendMailSchema } from "../../../../../modules/mail/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireAdminPermission("mail", "list");
    const url = new URL(request.url);
    const mailboxId = url.searchParams.get("mailboxId") ?? "";
    if (!UUID_RE.test(mailboxId)) throw new DomainError("VALIDATION");
    const rawFolder = url.searchParams.get("folder") ?? "inbox";
    const folder: MailFolder = rawFolder === "sent" || rawFolder === "trash" ? rawFolder : "inbox";
    const q = url.searchParams.get("q") ?? undefined;
    const result = await listMailboxMessages(actor, mailboxId, folder, q);
    return authJson({ data: result });
  } catch (error) {
    return authError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    requireSameOrigin(request);
    const actor = await requireAdminPermission("mail", "create");
    const body = await parseJsonWithLimit(request, sendMailSchema);
    const result = await sendCorporateEmail(actor, body.mailboxId, {
      to: body.to,
      cc: body.cc,
      subject: body.subject,
      textBody: body.textBody,
      inReplyTo: body.inReplyTo,
    });
    return authJson({ data: result }, 201);
  } catch (error) {
    return authError(error);
  }
}
