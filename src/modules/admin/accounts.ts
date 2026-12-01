import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { adminAuditLogs, adminLoginAttempts, adminUsers } from "../../db/schema/admin";
import type { Transaction } from "../../db/client";
import { DomainError, isPostgresUniqueViolation } from "../../globals/errors";
import { ADMIN_ROLES, assertAdminPermission, type AdminIdentity, type AdminRole } from "./access";
import { isValidAdminToken } from "./auth";

export const LEGACY_ADMIN: AdminIdentity = { id: "legacy", name: "مدیر اصلی (توکن)", role: "admin" };
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const HASH_BYTES = 64;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 5;
const MAX_SOURCE_FAILURES = 20;
const DUMMY_HASH = `scrypt$32768$8$1$${"0".repeat(32)}$${"0".repeat(128)}`;

export interface SafeAdminAccount {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
/** Internal authentication result; never send sessionVersion to the browser. */
export interface SessionAdminAccount extends SafeAdminAccount { sessionVersion: number }

const safeColumns = {
  id: adminUsers.id,
  email: adminUsers.email,
  name: adminUsers.name,
  role: adminUsers.role,
  isActive: adminUsers.isActive,
  createdAt: adminUsers.createdAt,
  updatedAt: adminUsers.updatedAt,
};
const accountInput = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  name: z.string().trim().min(1).max(128),
  password: z.string().min(12).max(256),
  role: z.enum(ADMIN_ROLES),
  isActive: z.boolean().optional(),
}).strict();
export type CreateAdminAccountInput = z.infer<typeof accountInput>;
export type UpdateAdminAccountInput = Partial<CreateAdminAccountInput> & { restore?: boolean | undefined };
const updateInput = accountInput.partial().extend({ restore: z.boolean().optional() }).strict()
  .refine((input) => Object.keys(input).length > 0);

function derivePassword(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, HASH_BYTES, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024 }, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
}

export async function hashAdminPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length < 12 || password.length > 256) {
    throw new DomainError("VALIDATION", "admin passwords must have 12 to 256 characters");
  }
  const salt = randomBytes(16);
  const hash = await derivePassword(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyAdminPassword(password: string, storedHash: string): Promise<boolean> {
  if (typeof password !== "string" || password.length > 256 || !password) return false;
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt" || parts[1] !== String(SCRYPT_N) ||
      parts[2] !== String(SCRYPT_R) || parts[3] !== String(SCRYPT_P) ||
      !/^[a-f0-9]{32}$/.test(parts[4] ?? "") || !/^[a-f0-9]{128}$/.test(parts[5] ?? "")) return false;
  const actual = await derivePassword(password, Buffer.from(parts[4]!, "hex"));
  return timingSafeEqual(actual, Buffer.from(parts[5]!, "hex"));
}

/** Account id + revocation version, encoded without dots for the existing signed-cookie primitive. */
export function accountSessionSubject(id: string, sessionVersion: number): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
      !Number.isSafeInteger(sessionVersion) || sessionVersion < 1) throw new DomainError("VALIDATION");
  return `account:${id}:${sessionVersion}`;
}

export function parseAccountSessionSubject(subject: string): { id: string; sessionVersion: number } | null {
  const match = /^account:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):([1-9][0-9]*)$/i.exec(subject);
  if (!match) return null;
  const sessionVersion = Number(match[2]);
  if (!Number.isSafeInteger(sessionVersion)) return null;
  return { id: match[1]!, sessionVersion };
}

/** Read the account on every authenticated request; changing role, active state or password applies immediately. */
export async function resolveAccountSession(id: string, sessionVersion: number): Promise<AdminIdentity | null> {
  const { db } = await import("../../db/client");
  const [account] = await db.select({ id: adminUsers.id, name: adminUsers.name, role: adminUsers.role })
    .from(adminUsers).where(and(eq(adminUsers.id, id), eq(adminUsers.isActive, true), isNull(adminUsers.deletedAt), eq(adminUsers.sessionVersion, sessionVersion)));
  return account ?? null;
}

function safeAccount(account: typeof adminUsers.$inferSelect): SafeAdminAccount {
  return { id: account.id, email: account.email, name: account.name, role: account.role,
    isActive: account.isActive, createdAt: account.createdAt, updatedAt: account.updatedAt };
}

interface LoginThrottleKey {
  key: string;
  maxFailures: number;
  resetOnSuccess: boolean;
}

/** Lock persistent counters in deterministic hash order so parallel guesses stay atomic and deadlock-free. */
async function attemptLoginWithKeys<T>(
  keys: LoginThrottleKey[],
  verify: (tx: Transaction) => Promise<T | null>,
): Promise<T> {
  const { db } = await import("../../db/client");
  const sorted = keys
    .map((entry) => ({
      ...entry,
      keyHash: createHash("sha256").update(`irice-admin:${entry.key}`).digest("hex"),
    }))
    .sort((a, b) => a.keyHash.localeCompare(b.keyHash));

  const result = await db.transaction(async (tx) => {
    const now = new Date();
    const expiredCutoff = new Date(now.getTime() - LOGIN_WINDOW_MS);
    const expiredKeys = tx
      .select({ keyHash: adminLoginAttempts.keyHash })
      .from(adminLoginAttempts)
      .where(
        and(
          lt(adminLoginAttempts.windowStartedAt, expiredCutoff),
          or(isNull(adminLoginAttempts.blockedUntil), lt(adminLoginAttempts.blockedUntil, now)),
        ),
      )
      .limit(100);
    await tx.delete(adminLoginAttempts).where(inArray(adminLoginAttempts.keyHash, expiredKeys));

    const locked: Array<{ entry: (typeof sorted)[number]; row: typeof adminLoginAttempts.$inferSelect }> = [];
    for (const entry of sorted) {
      await tx.insert(adminLoginAttempts).values({ keyHash: entry.keyHash }).onConflictDoNothing();
      const [attempt] = await tx.select().from(adminLoginAttempts).where(eq(adminLoginAttempts.keyHash, entry.keyHash)).for("update");
      if (!attempt) throw new Error("admin login counter missing");
      locked.push({ entry, row: attempt });
    }

    if (locked.some(({ row }) => row.blockedUntil && row.blockedUntil > now)) {
      return { error: "RATE_LIMITED" as const };
    }

    const account = await verify(tx);
    if (account) {
      for (const { entry } of locked) {
        if (!entry.resetOnSuccess) continue;
        await tx.update(adminLoginAttempts).set({ failures: 0, windowStartedAt: now, blockedUntil: null })
          .where(eq(adminLoginAttempts.keyHash, entry.keyHash));
      }
      return { account };
    }

    for (const { entry, row } of locked) {
      const withinWindow = now.getTime() - row.windowStartedAt.getTime() < LOGIN_WINDOW_MS;
      const failures = (withinWindow ? row.failures : 0) + 1;
      await tx.update(adminLoginAttempts).set({
        failures,
        windowStartedAt: withinWindow ? row.windowStartedAt : now,
        blockedUntil: failures >= entry.maxFailures ? new Date(now.getTime() + LOGIN_WINDOW_MS) : null,
      }).where(eq(adminLoginAttempts.keyHash, entry.keyHash));
    }
    return { error: "UNAUTHENTICATED" as const };
  });
  // Throw after commit: otherwise failed attempts roll back with the transaction.
  if (result.error) throw new DomainError(result.error);
  return result.account!;
}

async function attemptLogin<T>(key: string, verify: (tx: Transaction) => Promise<T | null>): Promise<T> {
  return attemptLoginWithKeys([{ key, maxFailures: MAX_FAILURES, resetOnSuccess: true }], verify);
}

export async function loginAdminAccount(
  email: string,
  password: string,
  options?: { sourceKey?: string | undefined },
): Promise<SessionAdminAccount> {
  const normalized = String(email).trim().toLowerCase().slice(0, 254);
  const sourceKey = options?.sourceKey?.trim().slice(0, 64);
  const throttleKeys: LoginThrottleKey[] = sourceKey
    ? [
        { key: `account:${normalized}:src:${sourceKey}`, maxFailures: MAX_FAILURES, resetOnSuccess: true },
        { key: `src:${sourceKey}`, maxFailures: MAX_SOURCE_FAILURES, resetOnSuccess: false },
      ]
    : [{ key: `account:${normalized}`, maxFailures: MAX_FAILURES, resetOnSuccess: true }];

  return attemptLoginWithKeys(throttleKeys, async (tx) => {
    const [account] = await tx.select().from(adminUsers).where(eq(adminUsers.email, normalized));
    const valid = await verifyAdminPassword(password, account?.passwordHash ?? DUMMY_HASH);
    if (!valid || !account?.isActive || account.deletedAt) return null;
    await tx.insert(adminAuditLogs).values({ actorId: account.id, actorName: account.name,
      action: "login", resource: "session", recordId: account.id });
    return { ...safeAccount(account), sessionVersion: account.sessionVersion };
  });
}

export async function loginAdminToken(token: string): Promise<AdminIdentity> {
  const { loadEnv } = await import("../../globals/config");
  return attemptLogin("legacy-token", async (tx) => {
    if (!token || token.length > 4096 || !isValidAdminToken(token, loadEnv().ADMIN_TOKEN)) return null;
    await tx.insert(adminAuditLogs).values({ actorId: null, actorName: LEGACY_ADMIN.name,
      action: "login", resource: "session", recordId: "legacy" });
    return LEGACY_ADMIN;
  });
}

async function assertActingAdmin(tx: Transaction, actor: AdminIdentity): Promise<void> {
  assertAdminPermission(actor, "users", "edit");
  if (actor.id === LEGACY_ADMIN.id) return;
  const [user] = await tx.select({ role: adminUsers.role, isActive: adminUsers.isActive })
    .from(adminUsers).where(eq(adminUsers.id, actor.id));
  if (!user?.isActive || user.role !== "admin") throw new DomainError("FORBIDDEN");
}

export async function createAdminAccount(input: CreateAdminAccountInput, actor: AdminIdentity): Promise<SafeAdminAccount> {
  assertAdminPermission(actor, "users", "create");
  const parsed = accountInput.safeParse(input);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const passwordHash = await hashAdminPassword(parsed.data.password);
  const { db } = await import("../../db/client");
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(729431012)`);
      await assertActingAdmin(tx, actor);
      const { password: _password, ...fields } = parsed.data;
      const [created] = await tx.insert(adminUsers).values({ ...fields, passwordHash }).returning();
      if (!created) throw new Error("failed to create administrator");
      await tx.insert(adminAuditLogs).values({ actorId: actor.id === "legacy" ? null : actor.id,
        actorName: actor.name, action: "create", resource: "users", recordId: created.id,
        details: { role: created.role, isActive: created.isActive } });
      return safeAccount(created);
    });
  } catch (error) {
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT", "admin email already exists");
    throw error;
  }
}

export async function updateAdminAccount(id: string, input: UpdateAdminAccountInput, actor: AdminIdentity): Promise<SafeAdminAccount> {
  assertAdminPermission(actor, "users", "edit");
  const parsed = updateInput.safeParse(input);
  if (!parsed.success) throw new DomainError("VALIDATION");
  const passwordHash = parsed.data.password ? await hashAdminPassword(parsed.data.password) : undefined;
  const { db } = await import("../../db/client");
  try {
    return await db.transaction(async (tx) => {
      // Serialize account changes so two admins cannot concurrently deactivate each other.
      await tx.execute(sql`select pg_advisory_xact_lock(729431012)`);
      await assertActingAdmin(tx, actor);
      const [current] = await tx.select().from(adminUsers).where(eq(adminUsers.id, id)).for("update");
      if (!current) throw new DomainError("NOT_FOUND");
      const nextRole = parsed.data.role ?? current.role;
      const nextActive = parsed.data.isActive ?? current.isActive;
      if (current.role === "admin" && current.isActive && !current.deletedAt && (nextRole !== "admin" || !nextActive)) {
        const [count] = await tx.select({ total: sql<number>`count(*)::int` }).from(adminUsers)
          .where(and(eq(adminUsers.role, "admin"), eq(adminUsers.isActive, true), isNull(adminUsers.deletedAt)));
        if ((count?.total ?? 0) <= 1) throw new DomainError("CONFLICT", "the last active administrator cannot be disabled or demoted");
      }
      const { password: _password, restore, ...fields } = parsed.data;
      const revoke = passwordHash !== undefined || parsed.data.isActive !== undefined || parsed.data.role !== undefined;
      const [updated] = await tx.update(adminUsers).set({ ...fields,
        ...(passwordHash ? { passwordHash } : {}),
        ...(restore ? { deletedAt: null } : {}),
        sessionVersion: revoke ? current.sessionVersion + 1 : current.sessionVersion,
        updatedAt: new Date(),
      }).where(eq(adminUsers.id, id)).returning();
      if (!updated) throw new Error("failed to update administrator");
      await tx.insert(adminAuditLogs).values({ actorId: actor.id === "legacy" ? null : actor.id,
        actorName: actor.name, action: "edit", resource: "users", recordId: updated.id,
        details: { changedFields: Object.keys(fields), passwordChanged: Boolean(passwordHash),
          role: updated.role, isActive: updated.isActive } });
      return safeAccount(updated);
    });
  } catch (error) {
    if (isPostgresUniqueViolation(error)) throw new DomainError("CONFLICT", "admin email already exists");
    throw error;
  }
}

export async function getAdminAccount(id: string): Promise<SafeAdminAccount | null> {
  const { db } = await import("../../db/client");
  const [account] = await db.select(safeColumns).from(adminUsers).where(eq(adminUsers.id, id));
  return account ?? null;
}

export interface AdminAccountListOptions {
  page?: number;
  perPage?: number;
  sort?: "name" | "email" | "role" | "createdAt" | "updatedAt";
  order?: "ASC" | "DESC";
  filter?: { q?: string; role?: AdminRole; isActive?: boolean };
}
export async function listAdminAccounts(options: AdminAccountListOptions = {}): Promise<{ data: SafeAdminAccount[]; total: number }> {
  const { db } = await import("../../db/client");
  const perPage = Math.max(1, Math.min(100, Math.floor(options.perPage ?? 25)));
  const page = Math.max(1, Math.min(100000, Math.floor(options.page ?? 1)));
  const filter = options.filter;
  const conditions = [];
  if (filter?.q) {
    const q = filter.q.slice(0, 128).replace(/[\\%_]/g, "\\$&");
    conditions.push(or(ilike(adminUsers.name, `%${q}%`), ilike(adminUsers.email, `%${q}%`)));
  }
  if (filter?.role) conditions.push(eq(adminUsers.role, filter.role));
  if (filter?.isActive !== undefined) conditions.push(eq(adminUsers.isActive, filter.isActive));
  const sort = safeColumns[options.sort ?? "createdAt"];
  const [data, [count]] = await Promise.all([
    db.select(safeColumns).from(adminUsers).where(and(...conditions))
      .orderBy(options.order === "ASC" ? asc(sort) : desc(sort)).limit(perPage).offset((page - 1) * perPage),
    db.select({ total: sql<number>`count(*)::int` }).from(adminUsers).where(and(...conditions)),
  ]);
  return { data, total: count?.total ?? 0 };
}
