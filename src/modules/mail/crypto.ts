import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { DomainError } from "../../globals/errors";

const LOCAL_PART_RE = /^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/;
const SSHA256_SALT_LEN = 8;

/**
 * Normalize and strictly validate a mailbox local-part (before @azdast.ir).
 * Disallows spaces, control chars, consecutive dots, or non-ASCII to keep IMAP/SMTP/DNS safe.
 */
export function normalizeLocalPart(raw: string): string {
  const cleaned = String(raw).trim().toLowerCase().split("@")[0]?.trim() ?? "";
  if (!LOCAL_PART_RE.test(cleaned) || cleaned.includes("..")) {
    throw new DomainError(
      "VALIDATION",
      "Invalid mailbox local part",
      { localPart: raw },
      "نام کاربری ایمیل سازمانی باید فقط شامل حروف انگلیسی کوچک، اعداد، نقطه، خط تیره یا زیرخط باشد.",
    );
  }
  return cleaned;
}

export function buildCorporateAddress(localPart: string, domain = "azdast.ir"): string {
  const normLocal = normalizeLocalPart(localPart);
  const normDomain = String(domain).trim().toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(normDomain)) {
    throw new DomainError("VALIDATION", "Invalid mail domain");
  }
  return `${normLocal}@${normDomain}`;
}

export function deriveLocalPartCandidate(emailOrName: string, fallbackPrefix = "admin"): string {
  const candidate = String(emailOrName)
    .trim()
    .toLowerCase()
    .split("@")[0]
    ?.replace(/[^a-z0-9._-]+/g, "")
    .replace(/^[._-]+|[._-]+$/g, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, 48);
  if (candidate && LOCAL_PART_RE.test(candidate) && !candidate.includes("..")) {
    return candidate;
  }
  return fallbackPrefix;
}

/** Generate a readable, URL/app-safe 16-character initial mailbox password. */
export function generateMailboxPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = randomBytes(16);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * Produce a Dovecot-native `{SSHA256}` salted hash:
 * `{SSHA256}` + base64(sha256(utf8(password) || salt8) || salt8).
 * Dovecot and Postfix SASL verify this natively with `default_pass_scheme = SSHA256`.
 */
export function dovecotSsha256Hash(password: string, salt: Buffer = randomBytes(SSHA256_SALT_LEN)): string {
  if (!password || password.length < 8 || password.length > 256) {
    throw new DomainError(
      "VALIDATION",
      "Mailbox password length invalid",
      {},
      "رمز عبور ایمیل باید بین ۸ تا ۲۵۶ کاراکتر باشد.",
    );
  }
  const digest = createHash("sha256").update(Buffer.from(password, "utf8")).update(salt).digest();
  const payload = Buffer.concat([digest, salt]);
  return `{SSHA256}${payload.toString("base64")}`;
}

export function verifyDovecotSsha256(password: string, stored: string): boolean {
  if (!stored.startsWith("{SSHA256}")) return false;
  const payload = Buffer.from(stored.slice("{SSHA256}".length), "base64");
  if (payload.length <= 32) return false;
  const expectedDigest = payload.subarray(0, 32);
  const salt = payload.subarray(32);
  const actualDigest = createHash("sha256").update(Buffer.from(password, "utf8")).update(salt).digest();
  return timingSafeEqual(expectedDigest, actualDigest);
}

function deriveAesKey(secretKeyMaterial: string): Buffer {
  return createHash("sha256").update(`irice-mailbox-secret-v1:${secretKeyMaterial}`).digest();
}

export function encryptMailboxSecret(plaintext: string, secretKeyMaterial: string): string {
  const key = deriveAesKey(secretKeyMaterial);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptMailboxSecret(ciphertext: string, secretKeyMaterial: string): string {
  const parts = ciphertext.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported mailbox secret format");
  }
  const iv = Buffer.from(parts[1]!, "base64");
  const tag = Buffer.from(parts[2]!, "base64");
  const encrypted = Buffer.from(parts[3]!, "base64");
  const key = deriveAesKey(secretKeyMaterial);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/**
 * Defense-in-depth HTML sanitization before rendering in a sandboxed iframe.
 * Strips active tags (script, iframe, object, embed, form), inline event handlers, and javascript: URIs.
 */
export function sanitizeEmailHtml(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_m, css: string) => `<style>${css.replace(/@import/gi, "")}</style>`)
    .replace(/<\/?(iframe|object|embed|applet|meta|base|link|form)\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}
