import { describe, expect, it } from "vitest";
import {
  buildCorporateAddress,
  decryptMailboxSecret,
  deriveLocalPartCandidate,
  dovecotSsha256Hash,
  encryptMailboxSecret,
  normalizeLocalPart,
  sanitizeEmailHtml,
  verifyDovecotSsha256,
} from "./crypto";

describe("corporate mail crypto and normalization", () => {
  it("normalizes and builds valid @azdast.ir addresses", () => {
    expect(normalizeLocalPart(" Ali.Aslani ")).toBe("ali.aslani");
    expect(normalizeLocalPart("support@azdast.ir")).toBe("support");
    expect(buildCorporateAddress("Sales-Team", "AZDAST.IR")).toBe("sales-team@azdast.ir");
  });

  it("rejects header-injection or invalid local parts", () => {
    expect(() => normalizeLocalPart("bad..dot")).toThrow();
    expect(() => normalizeLocalPart("علی")).toThrow();
    expect(() => normalizeLocalPart("bad\r\ncc:victim@x.com")).toThrow();
  });

  it("derives safe fallback local part when email/name has non-latin characters", () => {
    expect(deriveLocalPartCandidate("a77aslani@gmail.com")).toBe("a77aslani");
    expect(deriveLocalPartCandidate("مدیر تست", "manager")).toBe("manager");
  });

  it("generates and verifies Dovecot {SSHA256} hashes", () => {
    const hash = dovecotSsha256Hash("StrongMailPass123!");
    expect(hash.startsWith("{SSHA256}")).toBe(true);
    expect(verifyDovecotSsha256("StrongMailPass123!", hash)).toBe(true);
    expect(verifyDovecotSsha256("WrongPassword!", hash)).toBe(false);
  });

  it("round-trips AES-256-GCM encrypted mailbox app passwords", () => {
    const secret = "super-secret-admin-token-for-testing";
    const encrypted = encryptMailboxSecret("MyMailPass#2026", secret);
    expect(encrypted).not.toContain("MyMailPass");
    expect(decryptMailboxSecret(encrypted, secret)).toBe("MyMailPass#2026");
  });

  it("strips dangerous script tags and event handlers from HTML emails", () => {
    const dirty = `<p onclick="alert(1)">سلام</p><script>stealCookies()</script><a href="javascript:evil()">کلیک</a>`;
    const clean = sanitizeEmailHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("سلام");
  });
});
