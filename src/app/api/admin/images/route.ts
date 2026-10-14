import { db } from "../../../../db/client";
import { adminAuditLogs } from "../../../../db/schema/admin";
import { readImageUpload, removeUnattachedImage, saveAdminImage } from "../../../../modules/admin/images";
import { requireAdminPermission } from "../../../lib/admin";
import { authError, authJson, requireSameOrigin } from "../auth-http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  let filename: string | undefined;
  try {
    const actor = await requireAdminPermission("varieties", "edit");
    requireSameOrigin(request);
    const bytes = await readImageUpload(request);
    filename = await saveAdminImage(bytes);
    await db.insert(adminAuditLogs).values({
      actorId: actor.id === "legacy" ? null : actor.id,
      actorName: actor.name,
      action: "upload",
      resource: "images",
      recordId: filename,
      details: { byteLength: bytes.byteLength },
    });
    return authJson({ data: { fileUrl: `/media/images/${filename}` } }, 201);
  } catch (error) {
    if (filename) await removeUnattachedImage(filename).catch(() => undefined);
    return authError(error);
  }
}
