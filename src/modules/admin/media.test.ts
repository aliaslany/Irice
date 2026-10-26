import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_MEDIA_IMAGE_BYTES, MAX_VIDEO_BYTES, mediaType, readMediaUpload, saveAdminMedia, serveAdminMedia } from "./media";

const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
const mp4 = Uint8Array.from([0, 0, 0, 24, ...Buffer.from("ftypisom"), 0, 0, 0, 0, ...Buffer.from("isommp42"), 0, 0, 0, 8, ...Buffer.from("mdat")]);
const webm = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, ...Buffer.from("webm"), 0, 0, 0, 0]);
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "irice-media-"));
  vi.stubEnv("MEDIA_STORAGE_DIR", directory);
});
afterEach(async () => { vi.unstubAllEnvs(); await rm(directory, { recursive: true, force: true }); });

const upload = (bytes: Uint8Array | string, mime: string, filename?: string) => new Request("https://azdast.ir/api/admin/media", {
  method: "POST", body: bytes as Uint8Array<ArrayBuffer>, headers: { "Content-Type": mime, ...(filename ? { "X-Upload-Filename": encodeURIComponent(filename) } : {}) },
});

describe("admin media upload boundaries", () => {
  it("recognizes approved image and video signatures, not executable or unsupported content", () => {
    expect(mediaType(png)).toMatchObject({ extension: "png", mime: "image/png", mediaType: "image" });
    expect(mediaType(mp4)).toMatchObject({ extension: "mp4", mime: "video/mp4", mediaType: "video" });
    expect(mediaType(webm)).toMatchObject({ extension: "webm", mime: "video/webm", mediaType: "video" });
    for (const source of ["<svg onload=alert(1)>", "<script>alert(1)</script>", "<!doctype html>", "PKZIPFILE-not-video"]) {
      expect(mediaType(Buffer.from(source))).toBeNull();
    }
    const unsupported = mp4.slice(); unsupported.set(Buffer.from("qt  "), 8);
    expect(mediaType(unsupported)).toBeNull();
  });

  it("rejects MIME and original-extension spoofing", async () => {
    await expect(readMediaUpload(upload(png, "video/mp4", "video.mp4"))).rejects.toThrow();
    await expect(readMediaUpload(upload(mp4, "video/mp4", "movie.html"))).rejects.toThrow();
    await expect(readMediaUpload(upload("<svg>bad</svg>", "image/png", "image.png"))).rejects.toThrow();
    await expect(readMediaUpload(upload(png, "text/html", "image.png"))).rejects.toThrow();
    expect((await readMediaUpload(upload(mp4, "video/mp4", "فیلم.MP4"))).type.mediaType).toBe("video");
  });

  it("bounds declared and streamed sizes even when content-length is missing", async () => {
    for (const [mime, size] of [["image/png", MAX_MEDIA_IMAGE_BYTES + 1], ["video/mp4", MAX_VIDEO_BYTES + 1]] as const) {
      const request = upload(png, mime); request.headers.set("Content-Length", String(size));
      await expect(readMediaUpload(request)).rejects.toThrow();
    }
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024)); },
      cancel() { cancelled = true; },
    });
    const request = new Request("https://azdast.ir/api/admin/media", {
      method: "POST", body: stream, headers: { "Content-Type": "image/png" }, duplex: "half",
    } as RequestInit & { duplex: "half" });
    await expect(readMediaUpload(request)).rejects.toThrow();
    expect(cancelled).toBe(true);
  });

  it("saves only generated names and serves correct MIME, ranges and HEAD", async () => {
    const { filename } = await saveAdminMedia(mp4);
    expect(filename).toMatch(/^[0-9a-f-]{36}\.mp4$/);
    const full = await serveAdminMedia(new Request("https://azdast.ir/media/files/" + filename), filename);
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("video/mp4");
    expect(full.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await full.arrayBuffer())).toEqual(mp4);
    const partial = await serveAdminMedia(new Request("https://azdast.ir/", { headers: { Range: "bytes=4-11" } }), filename);
    expect(partial.status).toBe(206);
    expect(partial.headers.get("content-range")).toBe(`bytes 4-11/${mp4.byteLength}`);
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(mp4.slice(4, 12));
    const suffix = await serveAdminMedia(new Request("https://azdast.ir/", { headers: { Range: "bytes=-4" } }), filename);
    expect(new Uint8Array(await suffix.arrayBuffer())).toEqual(mp4.slice(-4));
    const head = await serveAdminMedia(new Request("https://azdast.ir/", { method: "HEAD" }), filename);
    expect(head.status).toBe(200); expect(head.headers.get("content-length")).toBe(String(mp4.byteLength));
    expect(await head.text()).toBe("");
    const invalid = await serveAdminMedia(new Request("https://azdast.ir/", { headers: { Range: "bytes=999999-" } }), filename);
    expect(invalid.status).toBe(416);
  });

  it("refuses traversal, renamed content and file/directory symlinks", async () => {
    for (const filename of ["../../etc/passwd", "%2e%2e%2f.env", "file.svg", "uuid.png", "/etc/irice.env"]) {
      expect((await serveAdminMedia(new Request("https://azdast.ir/"), filename)).status).toBe(404);
    }
    const filename = "4f50595d-4281-4f69-821b-cb0e46cce8b7.png";
    await writeFile(join(directory, "outside"), png);
    await symlink(join(directory, "outside"), join(directory, filename));
    expect((await serveAdminMedia(new Request("https://azdast.ir/"), filename)).status).toBe(404);
    const wrong = "4f50595d-4281-4f69-821b-cb0e46cce8b8.mp4";
    await writeFile(join(directory, wrong), png);
    expect((await serveAdminMedia(new Request("https://azdast.ir/"), wrong)).status).toBe(404);
    const target = join(directory, "actual"); await mkdir(target);
    const link = join(directory, "linked"); await symlink(target, link);
    vi.stubEnv("MEDIA_STORAGE_DIR", link);
    await expect(saveAdminMedia(png)).rejects.toThrow("real directory");
  });
});
