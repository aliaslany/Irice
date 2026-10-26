import { describe, expect, it } from "vitest";
import { DomainError } from "../../globals/errors";
import { assertAdminPermission, canAdmin, type AdminRole } from "./access";
import { accountSessionSubject, hashAdminPassword, parseAccountSessionSubject, verifyAdminPassword } from "./accounts";

describe("administrator permissions", () => {
  it("allows content editing without customer or financial access", () => {
    expect(canAdmin("content", "varieties", "edit")).toBe(true);
    expect(canAdmin("content", "reviews", "edit")).toBe(true);
    expect(canAdmin("content", "customers", "show")).toBe(false);
    expect(canAdmin("content", "orders", "show")).toBe(false);
    expect(canAdmin("content", "payments", "verify")).toBe(false);
    expect(canAdmin("content", "users", "create")).toBe(false);
  });

  it("separates shipping and financial actions", () => {
    expect(canAdmin("orders", "orders", "fulfill")).toBe(true);
    expect(canAdmin("orders", "returns", "approve")).toBe(true);
    expect(canAdmin("orders", "payments", "verify")).toBe(false);
    expect(canAdmin("finance", "orders", "show")).toBe(true);
    expect(canAdmin("finance", "orders", "fulfill")).toBe(false);
    expect(canAdmin("finance", "payments", "verify")).toBe(true);
    expect(canAdmin("finance", "returns", "approve")).toBe(false);
  });

  it("allows manual-order reference reads without adding catalog or customer writes", () => {
    for (const role of ["orders", "finance"] as const) {
      expect(canAdmin(role, "skus", "list")).toBe(true);
      expect(canAdmin(role, "skus", "show")).toBe(true);
      expect(canAdmin(role, "skus", "edit")).toBe(false);
      expect(canAdmin(role, "skus", "create")).toBe(false);
    }
    for (const resource of ["customers", "shipping_methods"]) {
      expect(canAdmin("finance", resource, "list")).toBe(true);
      expect(canAdmin("finance", resource, "edit")).toBe(false);
      expect(canAdmin("finance", resource, "create")).toBe(false);
    }
  });

  it("reserves account management and audit logs for full administrators", () => {
    expect(canAdmin("admin", "users", "create")).toBe(true);
    expect(canAdmin("admin", "auditLogs", "list")).toBe(true);
    for (const role of ["content", "orders", "finance"] as const) {
      expect(canAdmin(role, "users", "edit")).toBe(false);
      expect(canAdmin(role, "auditLogs", "show")).toBe(false);
    }
  });

  it("denies unknown and prototype-derived resource names, even to full administrators", () => {
    for (const role of ["admin", "content", "orders", "finance"] as const) {
      for (const resource of ["__proto__", "constructor", "toString", "unknown", "varieties/../users"]) {
        expect(canAdmin(role, resource, "edit")).toBe(false);
      }
    }
    expect(canAdmin("__proto__" as AdminRole, "users", "edit")).toBe(false);
  });

  it("throws a forbidden domain error on role bypass attempts", () => {
    expect(() => assertAdminPermission({ id: "u", name: "محتوا", role: "content" }, "users", "edit"))
      .toThrow(DomainError);
    try {
      assertAdminPermission({ id: "u", name: "مالی", role: "finance" }, "orders", "fulfill");
    } catch (error) {
      expect(error).toMatchObject({ code: "FORBIDDEN", status: 403 });
    }
  });
});

describe("administrator passwords", () => {
  it("uses unique salts and verifies the original password only", async () => {
    const password = "a-long-password-رمز-عبور";
    const [first, second] = await Promise.all([hashAdminPassword(password), hashAdminPassword(password)]);
    expect(first).not.toBe(second);
    expect(first).not.toContain(password);
    expect(await verifyAdminPassword(password, first)).toBe(true);
    expect(await verifyAdminPassword(password, second)).toBe(true);
    expect(await verifyAdminPassword("a-wrong-password", first)).toBe(false);
  });

  it("rejects weak/oversized new passwords and malformed stored hashes", async () => {
    await expect(hashAdminPassword("short")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(hashAdminPassword("x".repeat(257))).rejects.toMatchObject({ code: "VALIDATION" });
    for (const malformed of ["", "sha256$abcd", "scrypt$999999999$8$1$abc$def", "scrypt$32768$8$1$ZZ$00"]) {
      expect(await verifyAdminPassword("valid-long-password", malformed)).toBe(false);
    }
    expect(await verifyAdminPassword("x".repeat(257), "malformed")).toBe(false);
  });
});

describe("revocable administrator session subjects", () => {
  const id = "2ae1d8b4-7ab5-4b91-bfc1-b67fd364f0ef";

  it("round-trips the account id and session version", () => {
    expect(parseAccountSessionSubject(accountSessionSubject(id, 3))).toEqual({ id, sessionVersion: 3 });
  });

  it("rejects malformed subjects and impossible versions", () => {
    for (const subject of ["admin", `account:${id}:0`, `account:${id}:01`, `account:${id}:-1`,
      `account:${id}:1.2`, `account:${id}:9007199254740992`, "account:wrong-id:1"]) {
      expect(parseAccountSessionSubject(subject)).toBeNull();
    }
    expect(() => accountSessionSubject(id, 0)).toThrow(DomainError);
    expect(() => accountSessionSubject("admin", 1)).toThrow(DomainError);
  });
});
