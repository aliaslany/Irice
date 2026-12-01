import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../../../../../globals/errors";
import { assertAdminPermission, type AdminAction, type AdminIdentity } from "../../../../../modules/admin/access";

const state = vi.hoisted(() => ({ identity: null as AdminIdentity | null }));
const mailService = vi.hoisted(() => ({
  listAccessibleMailboxes: vi.fn(),
  provisionMailboxesForAllAdmins: vi.fn(),
  createMailbox: vi.fn(),
  getMailboxClientSetup: vi.fn(),
  updateMailboxSettings: vi.fn(),
  testMailboxConnectivity: vi.fn(),
  syncMailboxFromImap: vi.fn(),
  deleteMailbox: vi.fn(),
}));

vi.mock("../../../../lib/admin", () => ({
  requireAdminPermission: vi.fn(async (resource: string, action: AdminAction) => {
    if (!state.identity) throw new DomainError("UNAUTHENTICATED");
    assertAdminPermission(state.identity, resource, action);
    return state.identity;
  }),
}));
vi.mock("../../../../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));
vi.mock("../../../../../modules/mail/service", () => mailService);

import { GET as listBoxes, POST as createOrProvisionBoxes } from "./route";
import { DELETE as deleteBox, GET as getBox, PATCH as patchBox, POST as postBoxAction } from "./[id]/route";

const boxId = "11111111-1111-4111-8111-111111111111";
const adminId = "22222222-2222-4222-8222-222222222222";

function req(method = "GET", body: unknown = {}, origin: string | null = "https://azdast.ir", url = "https://azdast.ir/api/admin/mail/mailboxes") {
  return new Request(url, {
    method,
    ...(method === "GET"
      ? {}
      : {
          headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) },
          body: JSON.stringify(body),
        }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  state.identity = { id: adminId, name: "مدیر ارشد", role: "admin" };
  mailService.listAccessibleMailboxes.mockResolvedValue({ mailboxes: [], admins: [], domain: "azdast.ir", publicHost: "mail.azdast.ir" });
  mailService.createMailbox.mockResolvedValue({ mailbox: { id: boxId, address: "sales@azdast.ir" }, initialPassword: "pw" });
  mailService.getMailboxClientSetup.mockResolvedValue({ mailboxId: boxId, address: "sales@azdast.ir" });
  mailService.updateMailboxSettings.mockResolvedValue({ mailbox: { id: boxId, address: "support@azdast.ir" } });
  mailService.deleteMailbox.mockResolvedValue({ deleted: true, id: boxId, address: "support@azdast.ir" });
});

describe("manager mailbox CRUD HTTP handlers", () => {
  it("enforces authentication, superadmin roles, and same-origin protection", async () => {
    state.identity = null;
    expect((await listBoxes(req())).status).toBe(401);
    expect((await deleteBox(req("DELETE"), { params: Promise.resolve({ id: boxId }) })).status).toBe(401);

    state.identity = { id: adminId, name: "مسئول سفارش", role: "orders" };
    expect(
      (await createOrProvisionBoxes(req("POST", { action: "create", localPart: "x", displayName: "x" }))).status,
    ).toBe(403);
    expect((await deleteBox(req("DELETE"), { params: Promise.resolve({ id: boxId }) })).status).toBe(403);

    state.identity = { id: adminId, name: "مدیر ارشد", role: "admin" };
    expect((await deleteBox(req("DELETE", {}, "https://evil.example"), { params: Promise.resolve({ id: boxId }) })).status).toBe(403);
    expect(mailService.deleteMailbox).not.toHaveBeenCalled();
  });

  it("validates query/path UUIDs and forwards CRUD calls to mail service", async () => {
    expect((await listBoxes(req("GET", {}, null, "https://azdast.ir/api/admin/mail/mailboxes?adminUserId=bad"))).status).toBe(422);
    expect((await listBoxes(req("GET", {}, null, `https://azdast.ir/api/admin/mail/mailboxes?adminUserId=${adminId}`))).status).toBe(200);
    expect(mailService.listAccessibleMailboxes).toHaveBeenCalledWith(state.identity, { adminUserId: adminId });

    expect((await getBox(req(), { params: Promise.resolve({ id: boxId }) })).status).toBe(200);
    expect(mailService.getMailboxClientSetup).toHaveBeenCalledWith(state.identity, boxId);

    const patchRes = await patchBox(req("PATCH", { localPart: "support", isActive: false }), {
      params: Promise.resolve({ id: boxId }),
    });
    expect(patchRes.status).toBe(200);
    expect(mailService.updateMailboxSettings).toHaveBeenCalledWith(state.identity, boxId, {
      localPart: "support",
      isActive: false,
    });

    expect((await deleteBox(req("DELETE"), { params: Promise.resolve({ id: "not-a-uuid" }) })).status).toBe(422);
    const delRes = await deleteBox(req("DELETE"), { params: Promise.resolve({ id: boxId }) });
    expect(delRes.status).toBe(200);
    expect(mailService.deleteMailbox).toHaveBeenCalledWith(state.identity, boxId);
    expect(await delRes.json()).toEqual({ data: { deleted: true, id: boxId, address: "support@azdast.ir" } });
  });

  it("routes reset_password action cleanly", async () => {
    mailService.updateMailboxSettings.mockResolvedValueOnce({ mailbox: { id: boxId }, rotatedPassword: "newpw" });
    const res = await postBoxAction(req("POST", { action: "reset_password" }), {
      params: Promise.resolve({ id: boxId }),
    });
    expect(res.status).toBe(200);
    expect(mailService.updateMailboxSettings).toHaveBeenCalledWith(state.identity, boxId, { newPassword: "" });
  });
});
