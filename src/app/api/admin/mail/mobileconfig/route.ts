import { requireAdminPermission } from "../../../../lib/admin";
import { DomainError } from "../../../../../globals/errors";
import { authError } from "../../auth-http";
import { buildAppleMobileConfig } from "../../../../../modules/mail/mobileconfig";
import { getMailboxClientSetup } from "../../../../../modules/mail/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireAdminPermission("mail", "show");
    const mailboxId = new URL(request.url).searchParams.get("mailboxId") ?? "";
    if (!UUID_RE.test(mailboxId)) throw new DomainError("VALIDATION");
    const setup = await getMailboxClientSetup(actor, mailboxId);
    const xml = buildAppleMobileConfig({
      address: setup.address,
      displayName: setup.displayName,
      imapHost: setup.imap.host,
      imapPort: setup.imap.port,
      imapSecure: setup.imap.security === "SSL/TLS",
      smtpHost: setup.smtp.host,
      smtpPort: setup.smtp.portSsl,
      smtpSecure: true,
      domain: setup.domain,
    });
    const safeFilename = setup.address.replace(/[^a-z0-9._-]/gi, "_");
    return new Response(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/x-apple-aspen-config; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFilename}.mobileconfig"`,
        "Cache-Control": "no-store",
        Vary: "Cookie",
      },
    });
  } catch (error) {
    return authError(error);
  }
}
