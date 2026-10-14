import type { Transaction } from "../../db/client";
import { adminAuditLogs } from "../../db/schema/admin";
import type { AdminIdentity } from "./access";
import { consoleId } from "./console-validation";

/** Call inside the domain write's transaction; selected metadata contains no credentials or customer payloads. */
export async function recordAdminAudit(
  tx: Transaction,
  actor: AdminIdentity,
  resource: string,
  action: string,
  recordId: string,
  details: Record<string, unknown> = {},
): Promise<void> {
  await tx.insert(adminAuditLogs).values({
    actorId: actor.id === "legacy" ? null : consoleId(actor.id),
    actorName: actor.name,
    resource,
    action,
    recordId,
    details,
  });
}
