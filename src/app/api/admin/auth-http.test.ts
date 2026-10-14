import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));

import { authError, authJson, readLoginBody, requireSameOrigin } from "./auth-http";
import { DomainError } from "../../../globals/errors";

describe("admin authentication HTTP boundary", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accepts only the configured origin, independent of the request Host", () => {
    expect(() => requireSameOrigin(new Request("https://spoofed.invalid/api/admin/login", {
      method: "POST", headers: { origin: "https://azdast.ir" },
    }))).not.toThrow();
    for (const origin of [undefined, "null", "https://azdast.ir.attacker.invalid", "http://azdast.ir"]) {
      const headers = origin ? { origin } : {};
      expect(() => requireSameOrigin(new Request("https://azdast.ir/api/admin/login", {
        method: "POST", headers,
      }))).toThrow(DomainError);
    }
  });

  it("rejects form submissions, malformed JSON and oversized credentials", async () => {
    for (const [body, contentType] of [
      ['token=secret', 'application/x-www-form-urlencoded'],
      ['[]', 'application/json'],
      ['null', 'application/json'],
      ['{', 'application/json'],
      [JSON.stringify({ password: 'a'.repeat(8192) }), 'application/json'],
    ]) {
      await expect(readLoginBody(new Request("https://azdast.ir/api/admin/login", {
        method: "POST", headers: { "content-type": contentType! }, body: body!,
      }))).rejects.toThrow(DomainError);
    }
  });

  it("accepts a bounded JSON object", async () => {
    const body = { email: "operator@example.test", password: "long-test-password" };
    await expect(readLoginBody(new Request("https://azdast.ir/api/admin/login", {
      method: "POST", headers: { "content-type": "application/json; charset=utf-8" }, body: JSON.stringify(body),
    }))).resolves.toEqual(body);
  });

  it("never reflects exception details or credentials", async () => {
    const response = authError(new Error("password=private database-url=private"));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("private");
    const forbidden = authError(new DomainError("FORBIDDEN", "sensitive", { secret: "private" }));
    expect(await forbidden.text()).not.toContain("private");
  });

  it("prevents cached session responses", () => {
    const response = authJson({ data: null });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
  });
});
