import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../../../../globals/errors";
import { assertAdminPermission, type AdminIdentity } from "../../../../modules/admin/access";

const state = vi.hoisted(() => ({ actor: null as AdminIdentity | null }));
const uploads = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn(), remove: vi.fn(), audit: vi.fn() }));
vi.mock("../../../lib/admin", () => ({ requireAdminPermission: async (resource: string, action: "edit") => {
  if (!state.actor) throw new DomainError("UNAUTHENTICATED");
  assertAdminPermission(state.actor, resource, action); return state.actor;
} }));
vi.mock("../../../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));
vi.mock("../../../../db/client", () => ({ db: { insert: () => ({ values: uploads.audit }) } }));
vi.mock("../../../../modules/admin/media", () => ({ readMediaUpload: uploads.read, saveAdminMedia: uploads.save, removeUnattachedMedia: uploads.remove }));
import { POST } from "./route";

beforeEach(() => {
  vi.clearAllMocks();
  state.actor = { id: "legacy", role: "admin", name: "مدیر" };
  uploads.read.mockResolvedValue({ bytes: new Uint8Array(12) });
  uploads.save.mockResolvedValue({ filename: "4f50595d-4281-4f69-821b-cb0e46cce8b7.mp4", type: { mediaType: "video", mime: "video/mp4" } });
  uploads.audit.mockResolvedValue(undefined); uploads.remove.mockResolvedValue(undefined);
});
const request = (resource = "lots", origin = "https://azdast.ir") => new Request(`https://azdast.ir/api/admin/media?resource=${resource}`, {
  method: "POST", headers: { Origin: origin, "Content-Type": "video/mp4" }, body: "fixture",
});

describe("admin media upload authorization and cleanup", () => {
  it("requires authentication, matching resource edit permission and same origin before reading files", async () => {
    state.actor = null;
    expect((await POST(request())).status).toBe(401);
    state.actor = { id: "legacy", role: "finance", name: "مالی" };
    expect((await POST(request())).status).toBe(403);
    state.actor = { id: "legacy", role: "content", name: "محتوا" };
    expect((await POST(request("home_gallery", "https://evil.example"))).status).toBe(403);
    expect((await POST(request("payments"))).status).toBe(422);
    expect(uploads.read).not.toHaveBeenCalled(); expect(uploads.save).not.toHaveBeenCalled();
  });

  it("returns the persisted safe local URL and audits successful uploads for content staff", async () => {
    state.actor = { id: "legacy", role: "content", name: "محتوا" };
    const response = await POST(request("home_gallery"));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ data: { fileUrl: "/media/files/4f50595d-4281-4f69-821b-cb0e46cce8b7.mp4", mediaType: "video" } });
    expect(uploads.audit).toHaveBeenCalledWith(expect.objectContaining({ actorId: null, resource: "home_gallery", action: "upload" }));
  });

  it("removes a newly saved file if its audit cannot be committed", async () => {
    uploads.audit.mockRejectedValue(new Error("audit unavailable"));
    expect((await POST(request())).status).toBe(500);
    expect(uploads.remove).toHaveBeenCalledWith("4f50595d-4281-4f69-821b-cb0e46cce8b7.mp4");
  });
});
