import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("../../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir" }) }));
vi.mock("../../../modules/checkout/checkout", () => ({ verifyPayment: state.verify }));
import { GET, POST } from "./route";

const orderId = "c744663b-4aef-47e7-aeca-920567703ea2";
const providerId = "dp_ac53f940-fbc0-4fc5-b931-266e2f7167b4";
const callbackUrl = `https://azdast.ir/pay/callback?gateway=digipay&orderId=${orderId}`;
const purchase = { providerId, trackingCode: "571000000098", type: "24", amount: "1250000" };
const location = (response: Response) => response.headers.get("location");

beforeEach(() => {
  state.verify.mockReset();
  state.verify.mockResolvedValue({ orderId, orderNumber: "IR-123", success: true });
});

describe("payment gateway callback", () => {
  it("verifies a GET ZarinPal callback and redirects to the verified order", async () => {
    const response = await GET(new Request(`https://azdast.ir/pay/callback?Authority=A000001&Status=OK&orderId=${orderId}`));
    expect(state.verify).toHaveBeenCalledWith("A000001", "https://azdast.ir", undefined, {
      orderId, providerId: undefined, trackingCode: undefined, amount: undefined, type: undefined,
    });
    expect(response.status).toBe(303);
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("uses the merchant providerId instead of the browser ticket for a form POST, then switches to GET", async () => {
    const response = await POST(new Request(callbackUrl, { method: "POST", body: new URLSearchParams({ ...purchase, ticket: "browser-ticket", result: "0" }) }));
    expect(state.verify).toHaveBeenCalledWith(providerId, "https://azdast.ir", undefined, { ...purchase, orderId });
    expect(response.status).toBe(303);
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}`);
  });

  it("accepts exact safe numeric JSON amount and purchase type without coercing identifiers", async () => {
    const response = await POST(new Request(callbackUrl, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...purchase, amount: 1250000, type: 24 }),
    }));
    expect(response.status).toBe(303);
    expect(state.verify).toHaveBeenCalledWith(providerId, "https://azdast.ir", undefined, { ...purchase, orderId });
  });

  it("supports multipart form callbacks with their case-sensitive boundary", async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries(purchase)) form.set(key, value);
    const response = await POST(new Request(callbackUrl, { method: "POST", body: form }));
    expect(response.status).toBe(303);
    expect(state.verify).toHaveBeenCalledWith(providerId, "https://azdast.ir", undefined, { ...purchase, orderId });
  });

  it("passes callback correlation hints through to the authoritative verifier without trusting result=success", async () => {
    state.verify.mockResolvedValue({ orderId, orderNumber: "IR-123", success: false });
    const query = new URLSearchParams({ ...purchase, result: "success" });
    const response = await GET(new Request(`${callbackUrl}&${query}`));
    expect(state.verify).toHaveBeenCalledWith(providerId, "https://azdast.ir", undefined, { ...purchase, orderId });
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}`);
    expect(location(response)).not.toContain("pointsEarned");
  });

  it.each([
    { ...purchase, amount: undefined },
    { ...purchase, type: undefined },
    { ...purchase, providerId: undefined },
    { ...purchase, trackingCode: undefined },
    { ...purchase, amount: "-100" },
    { ...purchase, amount: "1e6" },
    { ...purchase, amount: "9007199254740992" },
    { ...purchase, type: "99" },
    { ...purchase, trackingCode: { id: "untrusted" } },
    { ...purchase, providerId: 9007199254740992 },
  ])("rejects incomplete or malformed DigiPay fields before touching the payment ledger: %j", async (payload) => {
    const response = await POST(new Request(callbackUrl, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
    }));
    expect(state.verify).not.toHaveBeenCalled();
    expect(response.status).toBe(303);
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}?payment=verification_failed`);
  });

  it("does not silently override a query field with a conflicting POST field", async () => {
    const response = await POST(new Request(`${callbackUrl}&amount=100`, { method: "POST", body: new URLSearchParams(purchase) }));
    expect(state.verify).not.toHaveBeenCalled();
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}?payment=verification_failed`);
  });

  it("rejects duplicate query/form fields and file values instead of selecting an arbitrary one", async () => {
    const query = new URLSearchParams(purchase);
    query.append("amount", "5");
    const duplicateQuery = await GET(new Request(`${callbackUrl}&${query}`));
    expect(location(duplicateQuery)).toContain("verification_failed");
    const form = new FormData();
    for (const [key, value] of Object.entries(purchase)) form.set(key, value);
    form.append("providerId", "different");
    expect(location(await POST(new Request(callbackUrl, { method: "POST", body: form })))).toContain("verification_failed");
    form.set("providerId", new Blob([providerId]), "reference.txt");
    expect(location(await POST(new Request(callbackUrl, { method: "POST", body: form })))).toContain("verification_failed");
    expect(state.verify).not.toHaveBeenCalled();
  });

  it("limits field and body sizes and handles invalid JSON without a server-error page", async () => {
    for (const body of ["{", JSON.stringify({ ...purchase, trackingCode: "x".repeat(129) }), " ".repeat(16385)]) {
      const response = await POST(new Request(callbackUrl, { method: "POST", headers: { "content-type": "application/json" }, body }));
      expect(response.status).toBe(303);
      expect(location(response)).toContain("verification_failed");
    }
    expect(state.verify).not.toHaveBeenCalled();
  });

  it("contains verifier errors and keeps untrusted URLs, messages and callback data out of redirects", async () => {
    state.verify.mockRejectedValue(new Error("private-token-123 https://evil.example"));
    const response = await POST(new Request(callbackUrl, { method: "POST", body: new URLSearchParams(purchase) }));
    expect(response.status).toBe(303);
    expect(location(response)).toBe(`https://azdast.ir/orders/${orderId}?payment=verification_failed`);
    expect(await response.text()).not.toContain("private-token");

    const malicious = await GET(new Request("https://azdast.ir/pay/callback?orderId=https://evil.example&Authority=A001"));
    expect(location(malicious)).toBe("https://azdast.ir/checkout?payment=verification_failed");
  });

  it("returns unknown or missing references to a fixed local destination", async () => {
    const missing = await GET(new Request("https://azdast.ir/pay/callback"));
    expect(location(missing)).toBe("https://azdast.ir/cart");
    expect(state.verify).not.toHaveBeenCalled();
    state.verify.mockRejectedValue(new Error("unknown authority"));
    const unknown = await GET(new Request("https://azdast.ir/pay/callback?Authority=unknown"));
    expect(location(unknown)).toBe("https://azdast.ir/checkout?payment=verification_failed");
  });

  it("does not use a browser ticket or tracking code alone as a persisted merchant reference", async () => {
    expect(location(await GET(new Request("https://azdast.ir/pay/callback?ticket=browser-only")))).toBe("https://azdast.ir/cart");
    expect(location(await GET(new Request("https://azdast.ir/pay/callback?trackingCode=571000000098")))).toBe("https://azdast.ir/checkout?payment=verification_failed");
    expect(state.verify).not.toHaveBeenCalled();
  });

  it("includes earned rewards only when server verification confirmed success", async () => {
    const reward = { pointsEarned: 20, newBadges: [{ code: "first-order" }, { code: "rice-fan" }] };
    state.verify.mockResolvedValue({ orderId, success: true, reward });
    const response = await GET(new Request("https://azdast.ir/pay/callback?Authority=A000001"));
    expect(new URL(location(response)!).searchParams.get("pointsEarned")).toBe("20");
    expect(new URL(location(response)!).searchParams.get("newBadges")).toBe("first-order,rice-fan");
    state.verify.mockResolvedValue({ orderId, success: false, reward });
    const failed = await GET(new Request("https://azdast.ir/pay/callback?Authority=A000001"));
    expect(new URL(location(failed)!).searchParams.has("pointsEarned")).toBe(false);
  });
});
