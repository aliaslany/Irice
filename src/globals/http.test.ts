import { describe, expect, it } from "vitest";
import { extractClientIp } from "./http";

describe("extractClientIp()", () => {
  it("ignores spoofable X-Real-IP and CF-Connecting-IP headers on direct-proxy setups", () => {
    const headers = new Headers({
      "x-real-ip": "203.0.113.99",
      "cf-connecting-ip": "203.0.113.88",
    });
    expect(extractClientIp(headers)).toBeUndefined();
  });

  it("extracts the rightmost proxy-validated IP from X-Forwarded-For and strips IPv4-mapped prefix", () => {
    const headers = new Headers({
      "x-real-ip": "203.0.113.99",
      "x-forwarded-for": "1.2.3.4, not-an-ip, ::ffff:198.51.100.42",
    });
    expect(extractClientIp(headers)).toBe("198.51.100.42");
  });

  it("returns undefined when X-Forwarded-For has no valid IP", () => {
    expect(extractClientIp(new Headers({ "x-forwarded-for": "garbage, 999.999.999.999" }))).toBeUndefined();
  });
});
