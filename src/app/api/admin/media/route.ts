import { db } from "../../../../db/client";
import { adminAuditLogs } from "../../../../db/schema/admin";
import { DomainError } from "../../../../globals/errors";
import { readMediaUpload, removeUnattachedMedia, saveAdminMedia } from "../../../../modules/admin/media";
import { requireAdminPermission } from "../../../lib/admin";
import { authError, authJson, requireSameOrigin } from "../auth-http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  let filename: string | undefined;
  try {
    const resource = new URL(request.url).searchParams.get("resource");
    if (resource !== "lots" && resource !== "home_gallery") throw new DomainError("VALIDATION");
    const actor = await requireAdminPermission(resource, "edit");
    requireSameOrigin(request);
    const { bytes } = await readMediaUpload(request);
    const saved = await saveAdminMedia(bytes);
    filename = saved.filename;
    await db.insert(adminAuditLogs).values({
      actorId: actor.id === "legacy" ? null : actor.id,
      actorName: actor.name, action: "upload", resource, recordId: filename,
      details: { byteLength: bytes.byteLength, mediaType: saved.type.mediaType, mime: saved.type.mime },
    });
    return authJson({ data: {
      fileUrl: `/media/files/${filename}`, mediaType: saved.type.mediaType, mime: saved.type.mime, byteLength: bytes.byteLength,
    } }, 201);
  } catch (error) {
    if (filename) await removeUnattachedMedia(filename).catch(() => undefined);
    return authError(error);
  }
}
