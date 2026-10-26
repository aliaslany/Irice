import { constants } from "node:fs";
import { lstat, mkdir, open, unlink, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { Readable } from "node:stream";
import { DomainError } from "../../globals/errors";
import { imageType, MAX_IMAGE_BYTES } from "./images";

export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_MEDIA_IMAGE_BYTES = MAX_IMAGE_BYTES;
const mediaNames = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|mp4|webm)$/;
const imageMimes = ["image/jpeg", "image/png", "image/webp"];
const videoMimes = ["video/mp4", "video/webm"];
const uploadExtensions: Record<string, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg"], "image/png": ["png"], "image/webp": ["webp"],
  "video/mp4": ["mp4"], "video/webm": ["webm"],
};

export interface MediaType {
  extension: "jpg" | "png" | "webp" | "mp4" | "webm";
  mime: string;
  mediaType: "image" | "video";
}

export class MediaValidationError extends DomainError {
  constructor(private readonly publicMessage: string) { super("VALIDATION"); }
  override get messageFa(): string { return this.publicMessage; }
}

/** Inspect bytes, rather than trusting the submitted MIME or original name. */
export function mediaType(bytes: Uint8Array): MediaType | null {
  const image = imageType(bytes);
  if (image) return { ...image, extension: image.extension as "jpg" | "png" | "webp", mediaType: "image" };
  const header = Buffer.from(bytes);
  if (header.byteLength >= 24 && header.toString("ascii", 4, 8) === "ftyp") {
    const boxSize = header.readUInt32BE(0);
    const brand = header.toString("ascii", 8, 12);
    const brands = ["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "M4V ", "dash", "MSNV"];
    if (boxSize >= 16 && boxSize <= Math.min(4096, bytes.byteLength) && brands.includes(brand)) {
      return { extension: "mp4", mime: "video/mp4", mediaType: "video" };
    }
  }
  if (header.byteLength >= 12 && header.readUInt32BE(0) === 0x1a45dfa3
    && header.subarray(0, Math.min(4096, header.length)).includes(Buffer.from("webm"))) {
    return { extension: "webm", mime: "video/webm", mediaType: "video" };
  }
  return null;
}

function maximumBytes(mime: string): number { return imageMimes.includes(mime) ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES; }

export async function readMediaUpload(request: Request): Promise<{ bytes: Uint8Array; type: MediaType }> {
  const mime = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (![...imageMimes, ...videoMimes].includes(mime)) {
    throw new MediaValidationError("فقط تصویر JPG، PNG یا WebP و ویدیوی MP4 یا WebM پذیرفته می‌شود.");
  }
  const nameHeader = request.headers.get("x-upload-filename");
  if (nameHeader) {
    let originalName: string;
    try { originalName = decodeURIComponent(nameHeader); } catch { throw new MediaValidationError("نام فایل معتبر نیست."); }
    const extension = originalName.split(".").pop()?.toLowerCase();
    if (!extension || !uploadExtensions[mime]?.includes(extension)) throw new MediaValidationError("پسوند فایل با نوع آن مطابقت ندارد.");
  }
  const limit = maximumBytes(mime);
  const contentLength = request.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > limit)) {
    throw new MediaValidationError(imageMimes.includes(mime) ? "حداکثر حجم تصویر ۸ مگابایت است." : "حداکثر حجم ویدیو ۵۰ مگابایت است.");
  }
  if (!request.body) throw new MediaValidationError("فایلی ارسال نشده است.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new MediaValidationError(imageMimes.includes(mime) ? "حداکثر حجم تصویر ۸ مگابایت است." : "حداکثر حجم ویدیو ۵۰ مگابایت است.");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const type = mediaType(bytes);
  if (!type || type.mime !== mime) throw new MediaValidationError("محتوای فایل با نوع اعلام‌شده مطابقت ندارد.");
  return { bytes, type };
}

function mediaDirectory(): string {
  const configured = process.env.MEDIA_STORAGE_DIR;
  if (configured && !isAbsolute(configured)) throw new Error("MEDIA_STORAGE_DIR must be an absolute directory");
  return configured ?? join(process.cwd(), "var", "media");
}

async function checkDirectory(create: boolean): Promise<string> {
  const directory = mediaDirectory();
  if (create) await mkdir(directory, { recursive: true, mode: 0o750 });
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw Object.assign(new Error("Media storage must be a real directory"), { code: stat.isSymbolicLink() ? "ELOOP" : "ENOTDIR" });
  }
  return directory;
}

export async function saveAdminMedia(bytes: Uint8Array): Promise<{ filename: string; type: MediaType }> {
  const type = mediaType(bytes);
  if (!type || bytes.byteLength > maximumBytes(type.mime)) throw new MediaValidationError("فایل معتبر نیست یا حجم آن بیشتر از حد مجاز است.");
  const directory = await checkDirectory(true);
  const filename = `${randomUUID()}.${type.extension}`;
  await writeFile(join(directory, filename), bytes, { flag: "wx", mode: 0o640 });
  return { filename, type };
}

export async function removeUnattachedMedia(filename: string): Promise<void> {
  if (!mediaNames.test(filename)) return;
  await unlink(join(await checkDirectory(false), filename));
}

function parseRange(value: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix < 1) return null;
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end && start < size ? { start, end } : null;
}

/** Public immutable media; range reads allow video playback without buffering the whole file. */
export async function serveAdminMedia(request: Request, filename: string): Promise<Response> {
  const notFound = () => new Response("Not found", { status: 404, headers: { "X-Content-Type-Options": "nosniff" } });
  if (!mediaNames.test(filename)) return notFound();
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const directory = await checkDirectory(false);
    handle = await open(join(directory, filename), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    const extension = filename.split(".").pop();
    const limit = extension === "mp4" || extension === "webm" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!stat.isFile() || stat.size === 0 || stat.size > limit) { await handle.close(); return notFound(); }
    const prefix = Buffer.alloc(Math.min(4096, stat.size));
    await handle.read(prefix, 0, prefix.length, 0);
    const type = mediaType(prefix);
    if (!type || type.extension !== extension) { await handle.close(); return notFound(); }
    const headers = new Headers({
      "Content-Type": type.mime, "Content-Length": String(stat.size), "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline",
    });
    const rangeHeader = request.headers.get("range");
    const range = rangeHeader ? parseRange(rangeHeader, stat.size) : { start: 0, end: stat.size - 1 };
    if (!range) {
      await handle.close();
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}`, "Accept-Ranges": "bytes" } });
    }
    if (rangeHeader) {
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${stat.size}`);
      headers.set("Content-Length", String(range.end - range.start + 1));
    }
    if (request.method === "HEAD") { await handle.close(); return new Response(null, { status: rangeHeader ? 206 : 200, headers }); }
    const stream = handle.createReadStream({ start: range.start, end: range.end, autoClose: true });
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: rangeHeader ? 206 : 200, headers });
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    if (["ENOENT", "ENOTDIR", "ELOOP"].includes((error as NodeJS.ErrnoException).code ?? "")) return notFound();
    throw error;
  }
}
