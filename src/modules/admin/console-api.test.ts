import { beforeEach, describe, expect, it, vi } from "vitest";
import { DomainError } from "../../globals/errors";
import { assertAdminPermission, type AdminIdentity, type AdminAction } from "./access";

const state = vi.hoisted(() => ({ identity: null as AdminIdentity | null }));
const data = vi.hoisted(() => ({
  listConsoleRecords: vi.fn(), getConsoleRecord: vi.fn(), createConsoleVariety: vi.fn(),
  createConsoleLot: vi.fn(), createConsoleSku: vi.fn(), createConsoleOrder: vi.fn(),
  createConsolePayment: vi.fn(), createConsoleCustomer: vi.fn(), createConsoleReview: vi.fn(),
  createConsoleReturn: vi.fn(), createConsoleBankAccount: vi.fn(),
  updateConsoleRecord: vi.fn(), deleteConsoleRecord: vi.fn(),
  fulfillConsoleOrder: vi.fn(), deliverConsoleOrder: vi.fn(), cancelConsoleOrder: vi.fn(), syncConsoleLotPackaging: vi.fn(), verifyConsolePayment: vi.fn(), resolveConsoleReturn: vi.fn(), consoleDashboard: vi.fn(),
}));
const accounts = vi.hoisted(() => ({ createAdminAccount: vi.fn(), updateAdminAccount: vi.fn() }));
vi.mock("../../app/lib/admin", () => ({
  getAdminIdentity: vi.fn(async () => state.identity),
  requireAdminPermission: vi.fn(async (resource: string, action: AdminAction) => {
    if (!state.identity) throw new DomainError("UNAUTHENTICATED");
    assertAdminPermission(state.identity, resource, action);
    return state.identity;
  }),
}));
vi.mock("../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));
vi.mock("./console-data", () => data);
vi.mock("./accounts", () => accounts);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { handleConsoleAction, handleConsoleCreate, handleConsoleDashboard, handleConsoleDelete, handleConsoleList, handleConsoleShow, handleConsoleUpdate } from "./console-api";

const id = "964538b3-0fa9-48ad-b2eb-676ec244c025";
const request = (method = "GET", body: unknown = {}, origin: string | null = "https://azdast.ir", url = "https://azdast.ir/api/admin/varieties") => new Request(url, {
  method,
  ...(method === "GET" ? {} : { headers: { "Content-Type": "application/json", ...(origin === null ? {} : { Origin: origin }) }, body: JSON.stringify(body) }),
});
const mutations = () => [data.createConsoleVariety, data.createConsoleLot, data.createConsoleSku, data.createConsoleOrder, data.createConsolePayment, data.createConsoleCustomer, data.createConsoleReview, data.createConsoleReturn, data.createConsoleBankAccount, data.updateConsoleRecord, data.deleteConsoleRecord, data.fulfillConsoleOrder, data.deliverConsoleOrder, data.cancelConsoleOrder, data.syncConsoleLotPackaging, data.verifyConsolePayment, data.resolveConsoleReturn, accounts.createAdminAccount, accounts.updateAdminAccount];

beforeEach(() => {
  vi.clearAllMocks();
  state.identity = { id, name: "مدیر", role: "admin" };
  data.listConsoleRecords.mockResolvedValue({ data: [{ id }], total: 1 });
  data.getConsoleRecord.mockResolvedValue({ id });
  data.createConsoleVariety.mockResolvedValue({ id });
  data.createConsoleLot.mockResolvedValue({ id });
  data.createConsoleSku.mockResolvedValue({ id });
  data.createConsoleOrder.mockResolvedValue({ id });
  data.createConsolePayment.mockResolvedValue({ id });
  data.createConsoleCustomer.mockResolvedValue({ id });
  data.createConsoleReview.mockResolvedValue({ id });
  data.createConsoleReturn.mockResolvedValue({ id });
  data.createConsoleBankAccount.mockResolvedValue({ id });
  data.updateConsoleRecord.mockResolvedValue({ id });
  data.deleteConsoleRecord.mockResolvedValue({ id });
  data.fulfillConsoleOrder.mockResolvedValue({ id, status: "fulfilled" });
  data.deliverConsoleOrder.mockResolvedValue({ id, status: "fulfilled", fulfilledAt: "2026-10-26T00:00:00.000Z" });
  data.cancelConsoleOrder.mockResolvedValue({ id, status: "cancelled" });
  data.syncConsoleLotPackaging.mockResolvedValue({ id, created: 3, unchanged: 2 });
  data.verifyConsolePayment.mockResolvedValue({ id, status: "paid" });
  data.resolveConsoleReturn.mockResolvedValue({ id, status: "completed" });
  data.consoleDashboard.mockResolvedValue({ pendingFulfillment: 3 });
});

describe("admin REST authentication and permissions", () => {
  it("requires a session before every data access or write", async () => {
    state.identity = null;
    const responses = await Promise.all([
      handleConsoleList(request(), "orders"), handleConsoleShow(request(), "payments", id),
      handleConsoleCreate(request("POST"), "varieties"), handleConsoleUpdate(request("PATCH"), "reviews", id),
      handleConsoleAction(request("POST"), "orders", id, "fulfill"), handleConsoleDashboard(),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401, 401]);
    expect(data.listConsoleRecords).not.toHaveBeenCalled();
    expect(data.getConsoleRecord).not.toHaveBeenCalled();
    expect(data.consoleDashboard).not.toHaveBeenCalled();
    for (const mutation of mutations()) expect(mutation).not.toHaveBeenCalled();
  });

  it.each(["orders", "payments", "customers", "users", "auditLogs", "bank_accounts"])("denies content staff access to %s", async (resource) => {
    state.identity = { id, name: "محتوا", role: "content" };
    expect((await handleConsoleList(request(), resource)).status).toBe(403);
    expect(data.listConsoleRecords).not.toHaveBeenCalled();
  });

  it("checks action permissions independently of read access", async () => {
    state.identity = { id, name: "مالی", role: "finance" };
    expect((await handleConsoleShow(request(), "orders", id)).status).toBe(200);
    expect((await handleConsoleAction(request("POST"), "orders", id, "fulfill")).status).toBe(403);
    expect(data.fulfillConsoleOrder).not.toHaveBeenCalled();
    state.identity = { id, name: "سفارش", role: "orders" };
    expect((await handleConsoleAction(request("POST"), "payments", id, "verify")).status).toBe(403);
    expect(data.verifyConsolePayment).not.toHaveBeenCalled();
  });

  it("allows an order operator to fulfill through the domain action", async () => {
    state.identity = { id, name: "سفارش", role: "orders" };
    const response = await handleConsoleAction(request("POST"), "orders", id, "fulfill");
    expect(response.status).toBe(200);
    expect(data.fulfillConsoleOrder).toHaveBeenCalledWith(id, state.identity);
    expect(await response.json()).toEqual({ data: { id, status: "fulfilled" } });
  });

  it("allows direct edits and creates for a full administrator", async () => {
    for (const resource of ["orders", "payments", "lots", "skus", "customers", "returns"]) {
      expect((await handleConsoleUpdate(request("PATCH", { status: "paid", quantityOnHandG: 1000 }), resource, id)).status).toBe(200);
    }
    expect(data.updateConsoleRecord).toHaveBeenCalled();
  });

  it("allows an administrator to soft delete records", async () => {
    const response = await handleConsoleDelete(request("DELETE"), "lots", id);
    expect(response.status).toBe(200);
    expect(data.deleteConsoleRecord).toHaveBeenCalledWith("lots", id, state.identity);
  });

  it.each(["content", "orders", "finance"] as const)("denies %s staff every recipient-account endpoint", async (role) => {
    state.identity = { id, name: "کارمند", role };
    const responses = await Promise.all([
      handleConsoleList(request(), "bank_accounts"),
      handleConsoleShow(request(), "bank_accounts", id),
      handleConsoleCreate(request("POST", { bankName: "بانک آزمایشی" }), "bank_accounts"),
      handleConsoleUpdate(request("PATCH", { isActive: true }), "bank_accounts", id),
      handleConsoleDelete(request("DELETE"), "bank_accounts", id),
    ]);
    expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403, 403]);
    expect(data.listConsoleRecords).not.toHaveBeenCalled();
    expect(data.getConsoleRecord).not.toHaveBeenCalled();
    for (const mutation of mutations()) expect(mutation).not.toHaveBeenCalled();
  });

  it("routes administrator bank creation and updates to the bank domain service", async () => {
    const input = { bankName: "بانک آزمایشی", accountHolder: "فروشنده آزمایشی", cardNumber: "6000000000000007", isActive: true };
    const response = await handleConsoleCreate(request("POST", input), "bank_accounts");
    expect(response.status).toBe(201);
    expect(data.createConsoleBankAccount).toHaveBeenCalledWith(input, state.identity);
    expect(await response.json()).toEqual({ data: { id } });
    expect((await handleConsoleUpdate(request("PATCH", { isActive: false }), "bank_accounts", id)).status).toBe(200);
    expect(data.updateConsoleRecord).toHaveBeenCalledWith("bank_accounts", id, { isActive: false }, state.identity);
  });
});

describe("admin REST write protection", () => {
  it.each([null, "https://evil.example", "http://azdast.ir", "https://azdast.ir.evil.example"])("rejects origin %s without executing a mutation", async (origin) => {
    const responses = await Promise.all([
      handleConsoleCreate(request("POST", {}, origin), "varieties"),
      handleConsoleUpdate(request("PATCH", { isPublished: true }, origin), "reviews", id),
      handleConsoleAction(request("POST", {}, origin), "orders", id, "fulfill"),
      handleConsoleCreate(request("POST", {}, origin), "users"),
    ]);
    expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403]);
    for (const mutation of mutations()) expect(mutation).not.toHaveBeenCalled();
  });

  it("requires JSON, rejects excessive action fields and requires a rejection note", async () => {
    const nonJson = new Request("https://azdast.ir/api/admin/orders", { method: "POST", headers: { Origin: "https://azdast.ir", "Content-Type": "text/plain" }, body: "{}" });
    expect((await handleConsoleAction(nonJson, "orders", id, "fulfill")).status).toBe(422);
    expect((await handleConsoleAction(request("POST", { status: "paid" }), "orders", id, "fulfill")).status).toBe(422);
    expect((await handleConsoleAction(request("POST", {}), "returns", id, "reject")).status).toBe(422);
    for (const mutation of mutations()) expect(mutation).not.toHaveBeenCalled();
  });

  it("rejects malformed IDs and unknown actions before data access", async () => {
    expect((await handleConsoleShow(request(), "orders", "';drop table orders;--")).status).toBe(422);
    expect((await handleConsoleAction(request("POST"), "orders", id, "paid")).status).toBe(404);
    expect(data.getConsoleRecord).not.toHaveBeenCalled();
    for (const mutation of mutations()) expect(mutation).not.toHaveBeenCalled();
  });

  it("bounds list pagination and rejects unknown SQL fields and filters", async () => {
    for (const suffix of ["?perPage=101", "?page=0", "?sort=passwordHash", "?filter=%7B%22passwordHash%22%3A%22x%22%7D"]) {
      expect((await handleConsoleList(request("GET", {}, null, `https://azdast.ir/api/admin/users${suffix}`), "users")).status).toBe(422);
    }
    expect(data.listConsoleRecords).not.toHaveBeenCalled();
  });

  it("does not leak exception messages or domain details", async () => {
    data.listConsoleRecords.mockRejectedValueOnce(new Error("postgres password=secret SELECT password_hash"));
    let response = await handleConsoleList(request(), "users");
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/secret|SELECT|password/);
    data.getConsoleRecord.mockRejectedValueOnce(new DomainError("CONFLICT", "private", { password: "secret" }));
    response = await handleConsoleShow(request(), "users", id);
    expect(await response.json()).toEqual({ error: { code: "CONFLICT", message: "این عملیات با وضعیت فعلی سفارش سازگار نیست." } });
  });
});


describe("admin consistency domain actions", () => {
  it("forwards explicit DigiPay reconciliation fields and normalizes Persian tracking digits", async () => {
    state.identity = { id, name: "مالی", role: "finance" };
    const response = await handleConsoleAction(request("POST", { trackingCode: " ۱۲۳۴۵۶ ", type: "13" }), "payments", id, "verify");
    expect(response.status).toBe(200);
    expect(data.verifyConsolePayment).toHaveBeenCalledWith(id, state.identity, { trackingCode: "123456", type: "13" });
  });

  it("rejects injected gateway correlation/amount fields and invalid purchase types", async () => {
    for (const input of [
      { trackingCode: "123", type: "99" },
      { trackingCode: "123", type: "0", providerId: "other-payment" },
      { trackingCode: "123", type: "0", amount: "1" },
      { trackingCode: "123", type: "0", orderId: id },
      { trackingCode: "" },
    ]) {
      expect((await handleConsoleAction(request("POST", input), "payments", id, "verify")).status).toBe(422);
    }
    expect(data.verifyConsolePayment).not.toHaveBeenCalled();
  });

  it("keeps empty payment verification payloads compatible with bank receipts and ZarinPal", async () => {
    expect((await handleConsoleAction(request("POST"), "payments", id, "verify")).status).toBe(200);
    expect(data.verifyConsolePayment).toHaveBeenCalledWith(id, state.identity);
  });

  it("allows content staff to add missing packaging but never cancel orders", async () => {
    state.identity = { id, name: "محتوا", role: "content" };
    expect((await handleConsoleAction(request("POST"), "lots", id, "sync_packaging")).status).toBe(200);
    expect(data.syncConsoleLotPackaging).toHaveBeenCalledWith(id, state.identity);
    expect((await handleConsoleAction(request("POST"), "orders", id, "cancel")).status).toBe(403);
    expect(data.cancelConsoleOrder).not.toHaveBeenCalled();
  });

  it("confirms receipt separately from dispatch, and requires fulfill permission", async () => {
    state.identity = { id, name: "مالی", role: "finance" };
    expect((await handleConsoleAction(request("POST"), "orders", id, "delivered")).status).toBe(403);
    state.identity = { id, name: "ارسال", role: "orders" };
    expect((await handleConsoleAction(request("POST"), "orders", id, "delivered")).status).toBe(200);
    expect(data.deliverConsoleOrder).toHaveBeenCalledWith(id, state.identity);
  });

  it("uses cancellation action and rejects injected status or packaging parameters", async () => {
    expect((await handleConsoleAction(request("POST"), "orders", id, "cancel")).status).toBe(200);
    expect(data.cancelConsoleOrder).toHaveBeenCalledWith(id, state.identity);
    data.cancelConsoleOrder.mockClear();
    expect((await handleConsoleAction(request("POST", { status: "paid" }), "orders", id, "cancel")).status).toBe(422);
    expect((await handleConsoleAction(request("POST", { overwrite: true }), "lots", id, "sync_packaging")).status).toBe(422);
    expect(data.cancelConsoleOrder).not.toHaveBeenCalled();
    expect(data.syncConsoleLotPackaging).not.toHaveBeenCalled();
  });
});
