import { requireAdminPermission } from "../../../../../lib/admin";
import { DomainError } from "../../../../../../globals/errors";
import { authError, authJson, requireSameOrigin } from "../../../auth-http";
import {
  deleteMailbox,
  getMailboxClientSetup,
  syncMailboxFromImap,
  testMailboxConnectivity,
  updateMailboxSettings,
} from "../../../../../../modules/mail/service";
import { mailboxActionSchema, parseJsonWithLimit, updateMailboxSchema } from "../../../../../../modules/mail/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    const actor = await requireAdminPermission("mail", "show");
    const { id } = await context.params;
    if (!UUID_RE.test(id)) throw new DomainError("VALIDATION");
    const setup = await getMailboxClientSetup(actor, id);
    return authJson({ data: setup });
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
    const body = await parseJsonWithLimit(request, updateMailboxSchema);
    const updated = await updateMailboxSettings(actor, id, body);
    return authJson({ data: updated });
  } catch (error) {
    return authError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    requireSameOrigin(request);
    const actor = await requireAdminPermission("mail", "edit");
    const { id } = await context.params;
    if (!UUID_RE.test(id)) throw new DomainError("VALIDATION");
    const body = await parseJsonWithLimit(request, mailboxActionSchema);

    if (body.action === "test") {
      const result = await testMailboxConnectivity(actor, id);
      return authJson({ data: result });
    }
    if (body.action === "sync") {
      const result = await syncMailboxFromImap(actor, id);
      return authJson({ data: result });
    }
    const result = await updateMailboxSettings(actor, id, { newPassword: body.password ?? "" });
    return authJson({ data: result });
  } catch (error) {
    return authError(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    requireSameOrigin(request);
    const actor = await requireAdminPermission("users", "delete");
    const { id } = await context.params;
    if (!UUID_RE.test(id)) throw new DomainError("VALIDATION");
    const deleted = await deleteMailbox(actor, id);
    return authJson({ data: deleted });
  } catch (error) {
    return authError(error);
  }
}
