import { describe, expect, it } from "vitest";
import { isDemoCatalogCode, isIndexablePassport } from "./indexing";

describe("catalog indexing policy", () => {
  it("keeps sample, test, and incoming passports out of search", () => {
    expect(isDemoCatalogCode("demo-hashemi")).toBe(true);
    expect(isDemoCatalogCode("DEMO-THM-1405-03")).toBe(true);
    expect(isDemoCatalogCode("test")).toBe(true);
    expect(isIndexablePassport({ code: "DEMO-THM-1405-03", status: "active" })).toBe(false);
    expect(isIndexablePassport({ code: "test", status: "active" })).toBe(false);
    expect(isIndexablePassport({ code: "THM-1405-03", status: "incoming" })).toBe(false);
  });
  it.each(["active", "depleted", "archived", "quarantined"])("keeps genuine %s passports available in search for traceability", (status) => {
    expect(isIndexablePassport({ code: "THM-1405-03", status })).toBe(true);
  });
});
