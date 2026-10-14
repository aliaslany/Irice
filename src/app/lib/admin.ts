import { cookies } from "next/headers";
import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { assertAdminPermission, type AdminAction, type AdminIdentity } from "../../modules/admin/access";
import { accountSessionSubject, LEGACY_ADMIN, parseAccountSessionSubject, resolveAccountSession } from "../../modules/admin/accounts";
import { createSessionToken, verifySessionToken } from "../../modules/identity/session";

export type { AdminIdentity, AdminRole, AdminAction } from "../../modules/admin/access";

export const ADMIN_COOKIE = "irice_admin";
const ADMIN_SUBJECT = "admin";
/** Deliberately shorter than a customer session — this cookie is worth more. */
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 8;

function secureCookies(): boolean {
  return loadEnv().SITE_URL.startsWith("https://");
}

export async function getIsAdmin(): Promise<boolean> {
  return (await getAdminIdentity())?.role === "admin";
}

export async function getAdminIdentity(): Promise<AdminIdentity | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE)?.value;
  const env = loadEnv();
  // The shared signing primitive decodes hex permissively; enforce the exact cookie grammar here.
  if (!token || !/^[^.]+\.[0-9]+\.[a-f0-9]{64}$/.test(token)) return null;
  const verified = verifySessionToken(token, env.ADMIN_TOKEN);
  if (!verified) return null;
  if (verified.customerId === ADMIN_SUBJECT) return LEGACY_ADMIN;
  const subject = parseAccountSessionSubject(verified.customerId);
  if (!subject) return null;
  return resolveAccountSession(subject.id, subject.sessionVersion);
}

export async function requireAdminPermission(resource: string, action: AdminAction): Promise<AdminIdentity> {
  const identity = await getAdminIdentity();
  if (!identity) throw new DomainError("UNAUTHENTICATED");
  assertAdminPermission(identity, resource, action);
  return identity;
}

/** Only callable from a Server Action or Route Handler — see ensureCartWithCookie's comment. */
export async function setAdminCookie(account?: { id: string; sessionVersion: number }): Promise<void> {
  const env = loadEnv();
  const store = await cookies();
  const subject = account ? accountSessionSubject(account.id, account.sessionVersion) : ADMIN_SUBJECT;
  const token = createSessionToken(subject, env.ADMIN_TOKEN, new Date(), ADMIN_SESSION_TTL_SECONDS);
  store.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    maxAge: ADMIN_SESSION_TTL_SECONDS,
    path: "/",
  });
}

export async function clearAdminCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE);
}
