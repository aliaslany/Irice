import { requireAdminPermission } from "../../../../lib/admin";
import { DomainError } from "../../../../../globals/errors";
import { authError, authJson, requireSameOrigin } from "../../auth-http";
import { createMailbox, listAccessibleMailboxes, provisionMailboxesForAllAdmins } from "../../../../../modules/mail/service";
import { mailboxCollectionActionSchema, parseJsonWithLimit } from "../../../../../modules/mail/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireAdminPermission("mail", "list");
    const adminUserId = new URL(request.url).searchParams.get("adminUserId")?.trim() || undefined;
    if (adminUserId && !UUID_RE.test(adminUserId)) {
      throw new DomainError("VALIDATION", "Invalid adminUserId filter");
    }
    const data = await listAccessibleMailboxes(actor, { adminUserId });
    return authJson({ data });
  } catch (error) {
    return authError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    requireSameOrigin(request);
    const actor = await requireAdminPermission("users", "create");
    const body = await parseJsonWithLimit(request, mailboxCollectionActionSchema);
    if (body.action === "provision_all") {
      const result = await provisionMailboxesForAllAdmins(actor);
      return authJson({ data: result }, 201);
    }
    const created = await createMailbox(actor, body);
    return authJson({ data: created }, 201);
  } catch (error) {
    return authError(error);
  }
}
