import { requireAdminPermission } from "../../../../../lib/admin";
import { DomainError } from "../../../../../../globals/errors";
import { authError, authJson, requireSameOrigin } from "../../../auth-http";
import { readMailboxMessage, updateMessageState } from "../../../../../../modules/mail/service";
import { parseJsonWithLimit, patchMailMessageSchema } from "../../../../../../modules/mail/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const actor = await requireAdminPermission("mail", "show");
    const { id } = await context.params;
    const mailboxId = new URL(request.url).searchParams.get("mailboxId") ?? "";
    if (!UUID_RE.test(id) || !UUID_RE.test(mailboxId)) throw new DomainError("VALIDATION");
    const msg = await readMailboxMessage(actor, mailboxId, id);
    return authJson({ data: msg });
  } catch (error) {
    return authError(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    requireSameOrigin(request);
    const actor = await requireAdminPermission("mail", "edit");
    const { id } = await context.params;
    if (!UUID_RE.test(id)) throw new DomainError("VALIDATION");
    const body = await parseJsonWithLimit(request, patchMailMessageSchema);
    const result = await updateMessageState(actor, body.mailboxId, id, {
      isRead: body.isRead,
      isStarred: body.isStarred,
      folder: body.folder,
    });
    return authJson({ data: result });
  } catch (error) {
    return authError(error);
  }
}
