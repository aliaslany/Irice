import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../../globals/errors";
import { assertAdminPermission, type AdminAction, type AdminIdentity } from "../../modules/admin/access";

const state = vi.hoisted(() => ({ origin: "https://azdast.ir" as string | null, identity: null as AdminIdentity | null }));
const actions = vi.hoisted(() => ({
  loginAdminAccount: vi.fn(), loginAdminToken: vi.fn(), resolveConsoleReturn: vi.fn(),
  markOrderFulfilled: vi.fn(), attachCertificateToLot: vi.fn(), saveCertificateFile: vi.fn(),
  setAdminCookie: vi.fn(), clearAdminCookie: vi.fn(),
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(state.origin === null ? {} : { origin: state.origin }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));
vi.mock("../../modules/admin/accounts", () => ({ loginAdminAccount: actions.loginAdminAccount, loginAdminToken: actions.loginAdminToken }));
vi.mock("../../modules/admin/console-data", () => ({ resolveConsoleReturn: actions.resolveConsoleReturn }));
vi.mock("../../modules/admin/operations", () => ({ markOrderFulfilled: actions.markOrderFulfilled, attachCertificateToLot: actions.attachCertificateToLot }));
vi.mock("../../modules/certificates/storage", () => ({
  saveCertificateFile: actions.saveCertificateFile,
  CertificateUploadError: class CertificateUploadError extends Error {},
}));
vi.mock("../lib/admin", () => ({
  setAdminCookie: actions.setAdminCookie, clearAdminCookie: actions.clearAdminCookie,
  requireAdminPermission: async (resource: string, action: AdminAction) => {
    if (!state.identity) throw new DomainError("UNAUTHENTICATED");
    assertAdminPermission(state.identity, resource, action);
    return state.identity;
  },
}));

import { adminLoginAction, adminLogoutAction, approveReturnAction, attachCertificateAction, markFulfilledAction, rejectReturnAction } from "./admin-actions";

const id = "964538b3-0fa9-48ad-b2eb-676ec244c025";
function form(values: Record<string, string | File>): FormData {
  const result = new FormData();
  for (const [key, value] of Object.entries(values)) result.set(key, value);
  return result;
}
const domainWrites = () => [actions.resolveConsoleReturn, actions.markOrderFulfilled, actions.attachCertificateToLot, actions.saveCertificateFile];
beforeEach(() => {
  vi.clearAllMocks();
  state.origin = "https://azdast.ir";
  state.identity = { id, role: "admin", name: "مدیر" };
  actions.saveCertificateFile.mockResolvedValue("/certificates/file/test.pdf");
});

describe("admin Server Action boundary", () => {
  it.each([null, "https://evil.example", "http://azdast.ir"])("rejects origin %s for all entry points before credentials or writes", async (origin) => {
    state.origin = origin;
    for (const action of [adminLoginAction, approveReturnAction, rejectReturnAction, markFulfilledAction, attachCertificateAction]) {
      expect((await action(form({ token: "test-token", orderId: id, returnRequestId: id }))).ok).toBe(false);
    }
    await expect(adminLogoutAction()).rejects.toMatchObject({ code: "FORBIDDEN" });
    for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
  });

  it("checks staff permissions independently of the legacy pages", async () => {
    state.identity = { id, role: "content", name: "محتوا" };
    expect((await approveReturnAction(form({ returnRequestId: id }))).ok).toBe(false);
    expect((await rejectReturnAction(form({ returnRequestId: id, resolutionNote: "رد شد" }))).ok).toBe(false);
    expect((await markFulfilledAction(form({ orderId: id }))).ok).toBe(false);
    for (const write of domainWrites()) expect(write).not.toHaveBeenCalled();
    state.identity = null;
    expect((await attachCertificateAction(new FormData())).ok).toBe(false);
    for (const write of domainWrites()) expect(write).not.toHaveBeenCalled();
  });

  it("passes the actor into fulfillment and rejects malformed record identifiers", async () => {
    state.identity = { id, role: "orders", name: "ارسال" };
    expect(await markFulfilledAction(form({ orderId: id }))).toEqual({ ok: true });
    expect(actions.markOrderFulfilled).toHaveBeenCalledWith(id, state.identity);
    actions.markOrderFulfilled.mockClear();
    expect((await markFulfilledAction(form({ orderId: "not-a-uuid" }))).ok).toBe(false);
    expect(actions.markOrderFulfilled).not.toHaveBeenCalled();
  });

  it("bounds credentials without silently truncating them or mixing login methods", async () => {
    for (const input of [{ email: "x".repeat(255), password: "p" }, { token: "x".repeat(4097) }, { token: "t", email: "admin@example.test", password: "p" }, { password: "p" }]) {
      expect((await adminLoginAction(form(input))).ok).toBe(false);
    }
    expect(actions.loginAdminAccount).not.toHaveBeenCalled();
    expect(actions.loginAdminToken).not.toHaveBeenCalled();
    expect(actions.setAdminCookie).not.toHaveBeenCalled();
  });

  it("rejects impossible certificate dates and oversized metadata before saving uploads", async () => {
    const input = { lotCode: "TEST-1", kind: "lab_analysis", issuer: "lab", issuedAt: "2026-02-30", file: new File(["pdf"], "report.pdf") };
    expect((await attachCertificateAction(form(input))).ok).toBe(false);
    expect((await attachCertificateAction(form({ ...input, issuedAt: "2026-10-14", issuer: "x".repeat(129) }))).ok).toBe(false);
    for (const write of domainWrites()) expect(write).not.toHaveBeenCalled();
  });

  it("audits content-staff certificate uploads through the actor-aware domain helper", async () => {
    state.identity = { id, role: "content", name: "محتوا" };
    expect(await attachCertificateAction(form({ lotCode: "TEST-1", kind: "lab_analysis", issuer: "lab", issuedAt: "2026-10-14", file: new File(["pdf"], "report.pdf") }))).toEqual({ ok: true });
    expect(actions.attachCertificateToLot).toHaveBeenCalledWith(expect.objectContaining({ lotCode: "TEST-1", fileUrl: "/certificates/file/test.pdf" }), state.identity);
  });
});
