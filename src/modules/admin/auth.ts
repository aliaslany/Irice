/**
 * Constant-time comparison for the existing bootstrap/recovery token.
 * Named accounts, password hashing and login throttling live in accounts.ts;
 * roles live in access.ts. Both login methods use the signed admin cookie.
 */
import { timingSafeEqual } from "node:crypto";

/** Constant-time comparison — the whole point of a shared secret is that guessing it must not get easier by timing how fast "wrong" comes back. */
export function isValidAdminToken(candidate: string, expected: string): boolean {
  const candidateBuf = Buffer.from(candidate);
  const expectedBuf = Buffer.from(expected);
  if (candidateBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(candidateBuf, expectedBuf);
}
