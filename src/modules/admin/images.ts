import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DomainError } from "../../globals/errors";

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const imageNames = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function imageType(bytes: Uint8Array): { extension: string; mime: string } | null {
  if (bytes.byteLength < 12) return null;
  const buffer = Buffer.from(bytes);
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { extension: "jpg", mime: "image/jpeg" };
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { extension: "png", mime: "image/png" };
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return { extension: "webp", mime: "image/webp" };
  return null;
}

export async function readImageUpload(request: Request): Promise<Uint8Array> {
  const claimedMime = request.headers.get("content-type")?.split(";")[0]?.trim();
  if (!["image/jpeg", "image/png", "image/webp"].includes(claimedMime ?? "")) throw new DomainError("VALIDATION");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) throw new DomainError("VALIDATION");
  if (!request.body) throw new DomainError("VALIDATION");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) { await reader.cancel(); throw new DomainError("VALIDATION"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  if (imageType(bytes)?.mime !== claimedMime) throw new DomainError("VALIDATION");
  return bytes;
}

function imageDirectory(): string { return join(process.cwd(), "var", "images"); }

export async function saveAdminImage(bytes: Uint8Array): Promise<string> {
  const type = imageType(bytes);
  if (!type || bytes.byteLength > MAX_IMAGE_BYTES) throw new DomainError("VALIDATION");
  await mkdir(imageDirectory(), { recursive: true, mode: 0o750 });
  const filename = `${randomUUID()}.${type.extension}`;
  await writeFile(join(imageDirectory(), filename), bytes, { flag: "wx", mode: 0o640 });
  return filename;
}

export async function removeUnattachedImage(filename: string): Promise<void> {
  if (!imageNames.test(filename)) return;
  await unlink(join(imageDirectory(), filename));
}

export async function publicAdminImage(filename: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!imageNames.test(filename)) return null;
  try {
    const bytes = await readFile(join(imageDirectory(), filename));
    const type = imageType(bytes);
    if (!type || bytes.byteLength > MAX_IMAGE_BYTES) return null;
    return { bytes: new Uint8Array(bytes), mime: type.mime };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
