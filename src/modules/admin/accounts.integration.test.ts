import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { adminAuditLogs, adminLoginAttempts, adminUsers } from "../../db/schema/admin";
import { LEGACY_ADMIN, createAdminAccount, loginAdminAccount, loginAdminToken, resolveAccountSession, updateAdminAccount } from "./accounts";
import type { AdminIdentity, AdminRole } from "./access";
import { loadEnv } from "../../globals/config";

const password = "disposable-test-password-123";
async function resetDb() {
  await db.execute(`truncate table admin_audit_logs, admin_login_attempts, admin_users restart identity cascade`);
}
beforeEach(resetDb);
afterAll(resetDb);

async function create(role: AdminRole = "admin") {
  return createAdminAccount({ email: `${randomUUID()}@example.test`, name: "مدیر آزمایشی", password, role }, LEGACY_ADMIN);
}
function identity(account: { id: string; name: string; role: AdminRole }): AdminIdentity {
  return { id: account.id, name: account.name, role: account.role };
}

describe("administrator account persistence", () => {
  it("returns allowlisted fields, stores a salted hash and never audits credentials", async () => {
    const account = await createAdminAccount({ email: "  CONTENT@Example.Test  ", name: "  محتوا  ", password, role: "content" }, LEGACY_ADMIN);
    expect(account.email).toBe("content@example.test");
    expect(account.name).toBe("محتوا");
    expect(account).not.toHaveProperty("passwordHash");
    expect(account).not.toHaveProperty("sessionVersion");
    const [stored] = await db.select().from(adminUsers).where(eq(adminUsers.id, account.id));
    expect(stored?.passwordHash).toMatch(/^scrypt\$/);
    expect(stored?.passwordHash).not.toContain(password);
    const logs = await db.select().from(adminAuditLogs);
    expect(logs).toHaveLength(1);
    expect(JSON.stringify(logs)).not.toMatch(/disposable-test-password|passwordHash|password_hash/);
  });

  it("revokes existing sessions on password, role and active-state changes", async () => {
    const admin = await create();
    const operator = await create("content");
    const actor = identity(admin);
    const loggedIn = await loginAdminAccount(operator.email, password);
    expect(await resolveAccountSession(operator.id, loggedIn.sessionVersion)).toEqual(identity(operator));
    await updateAdminAccount(operator.id, { password: "new-disposable-password-456" }, actor);
    expect(await resolveAccountSession(operator.id, loggedIn.sessionVersion)).toBeNull();
    const next = await loginAdminAccount(operator.email, "new-disposable-password-456");
    await updateAdminAccount(operator.id, { role: "orders" }, actor);
    expect(await resolveAccountSession(operator.id, next.sessionVersion)).toBeNull();
    const afterRole = await loginAdminAccount(operator.email, "new-disposable-password-456");
    expect(afterRole.role).toBe("orders");
    await updateAdminAccount(operator.id, { isActive: false }, actor);
    expect(await resolveAccountSession(operator.id, afterRole.sessionVersion)).toBeNull();
    await expect(loginAdminAccount(operator.email, "new-disposable-password-456")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("prevents last-admin lockout, including competing administrator updates", async () => {
    const first = await create();
    await expect(updateAdminAccount(first.id, { isActive: false }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(updateAdminAccount(first.id, { role: "content" }, LEGACY_ADMIN)).rejects.toMatchObject({ code: "CONFLICT" });
    const second = await create();
    const results = await Promise.allSettled([
      updateAdminAccount(second.id, { isActive: false }, identity(first)),
      updateAdminAccount(first.id, { isActive: false }, identity(second)),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rows = await db.select().from(adminUsers);
    expect(rows.filter((row) => row.role === "admin" && row.isActive)).toHaveLength(1);
  });

  it("rejects account mass assignment and writes no audit on rejected changes", async () => {
    const account = await create();
    await expect(updateAdminAccount(account.id, { sessionVersion: 99 } as never, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(createAdminAccount({ email: "x@example.test", name: "x", password, role: "admin", passwordHash: "chosen" } as never, LEGACY_ADMIN)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(await db.select().from(adminAuditLogs)).toHaveLength(1);
    expect(await resolveAccountSession(account.id, 1)).not.toBeNull();
  });
});

describe("shared persistent administrator login throttling", () => {
  it("commits failures and blocks even a correct password after repeated attempts", async () => {
    const account = await create();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(loginAdminAccount(account.email.toUpperCase(), "incorrect-password")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    }
    await expect(loginAdminAccount(account.email, password)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    const [counter] = await db.select().from(adminLoginAttempts);
    expect(counter?.failures).toBe(5);
    expect(counter?.blockedUntil?.getTime()).toBeGreaterThan(Date.now());
    const logs = await db.select().from(adminAuditLogs);
    expect(logs.filter((log) => log.action === "login")).toHaveLength(0);
  });

  it("serializes simultaneous failures on the same credential", async () => {
    const account = await create();
    const outcomes = await Promise.allSettled(Array.from({ length: 7 }, () => loginAdminAccount(account.email, "incorrect-password")));
    expect(outcomes.every((outcome) => outcome.status === "rejected")).toBe(true);
    const [counter] = await db.select().from(adminLoginAttempts);
    expect(counter?.failures).toBe(5);
    expect(outcomes.filter((outcome) => outcome.status === "rejected" && outcome.reason.code === "RATE_LIMITED")).toHaveLength(2);
  });

  it("also limits legacy-token attempts without replacing the configured token", async () => {
    const token = loadEnv().ADMIN_TOKEN;
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(loginAdminToken("wrong-token")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    }
    await expect(loginAdminToken(token)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await db.delete(adminLoginAttempts);
    expect(await loginAdminToken(token)).toEqual(LEGACY_ADMIN);
  });

  it("isolates email lockouts by source key so attackers cannot lock out staff from another IP", async () => {
    const account = await create();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(
        loginAdminAccount(account.email, "incorrect-password", { sourceKey: "198.51.100.10" }),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    }

    await expect(
      loginAdminAccount(account.email, password, { sourceKey: "198.51.100.10" }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });

    // A legitimate staff member on another IP is not locked out.
    const loggedIn = await loginAdminAccount(account.email, password, { sourceKey: "203.0.113.25" });
    expect(loggedIn.id).toBe(account.id);

    // One offending IP is also bounded across distinct emails.
    for (let i = 0; i < 15; i++) {
      await expect(
        loginAdminAccount(`missing-${i}@example.test`, "incorrect-password", { sourceKey: "198.51.100.10" }),
      ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    }
    await expect(
      loginAdminAccount(`another@example.test`, "incorrect-password", { sourceKey: "198.51.100.10" }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
  });

  it("prunes stale expired login attempt rows so table growth remains bounded", async () => {
    const staleDate = new Date(Date.now() - 20 * 60 * 1000);
    await db.insert(adminLoginAttempts).values([
      { keyHash: "a".repeat(64), failures: 3, windowStartedAt: staleDate, blockedUntil: null },
      { keyHash: "b".repeat(64), failures: 5, windowStartedAt: staleDate, blockedUntil: staleDate },
    ]);

    const account = await create();
    await loginAdminAccount(account.email, password, { sourceKey: "198.51.100.55" });

    const remaining = await db.select().from(adminLoginAttempts);
    expect(remaining.some((row) => row.keyHash === "a".repeat(64) || row.keyHash === "b".repeat(64))).toBe(false);
  });
});
