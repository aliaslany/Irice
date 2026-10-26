import { beforeEach, describe, expect, it, vi } from "vitest";
import { DigipayError } from "../payments/digipay";

const state = vi.hoisted(() => ({
  payment: {} as Record<string, unknown>,
  verify: vi.fn(), settle: vi.fn(), audit: vi.fn(), transaction: vi.fn(), select: vi.fn(),
}));
vi.mock("../../globals/config", () => ({ loadEnv: () => ({ SITE_URL: "https://azdast.ir", ZARINPAL_MERCHANT_ID: "configured-merchant", ZARINPAL_SANDBOX: false }) }));
vi.mock("../../db/client", () => ({ db: { select: state.select, transaction: state.transaction } }));
vi.mock("../checkout/checkout", () => ({ verifyPayment: state.verify, settlePendingPayment: state.settle, cancelOrder: vi.fn() }));
vi.mock("./audit", () => ({ recordAdminAudit: state.audit }));
vi.mock("../identity/sms", () => ({ notifyOrderPaid: vi.fn(), notifyOrderPlaced: vi.fn(), notifyOrderShipped: vi.fn(), notifyOrderCancelled: vi.fn(), notifyOrderSuspended: vi.fn() }));

import { verifyConsolePayment } from "./console-data";

const paymentId = "123e4567-e89b-12d3-a456-426614174000";
const orderId = "123e4567-e89b-12d3-a456-426614174001";
const finance = { id: "legacy", name: "مالی", role: "finance" as const };

beforeEach(() => {
  vi.clearAllMocks();
  state.payment = { id: paymentId, orderId, provider: "digipay", authority: "dp_persisted-attempt", amountRial: 2500000, status: "pending", deletedAt: null };
  const query = {
    from: () => query, where: () => query, $dynamic: () => query, leftJoin: () => query,
    limit: async () => [state.payment],
  };
  state.select.mockImplementation(() => query);
});

describe("administrator DigiPay reconciliation", () => {
  it.each([{}, { trackingCode: "actual-purchase" }, { type: "0" }])("requires both actual callback fields before gateway verification: %o", async (input) => {
    await expect(verifyConsolePayment(paymentId, finance, input)).rejects.toMatchObject({ code: "VALIDATION" });
    expect(state.verify).not.toHaveBeenCalled();
    expect(state.settle).not.toHaveBeenCalled();
    expect(state.audit).not.toHaveBeenCalled();
  });

  it.each(["0", "11", "5", "13", "24"])("uses stored reference, amount and order with explicit purchase type %s", async (type) => {
    state.verify.mockResolvedValue({ orderId, orderNumber: "IR-TEST", success: true });
    await verifyConsolePayment(paymentId, finance, { trackingCode: " actual-purchase ", type });
    expect(state.verify).toHaveBeenCalledWith("dp_persisted-attempt", "https://azdast.ir", expect.any(Function), {
      trackingCode: "actual-purchase", type, providerId: "dp_persisted-attempt", amount: "2500000", orderId,
    });
    // Reconciliation never bypasses the authoritative gateway/settlement path.
    expect(state.settle).not.toHaveBeenCalled();
    expect(state.transaction).not.toHaveBeenCalled();
    expect(state.audit).not.toHaveBeenCalled();
    const auditWithinSettlement = state.verify.mock.calls[0]![2];
    const transaction = {};
    await auditWithinSettlement(transaction, { orderId, orderNumber: "IR-TEST", success: true });
    expect(state.audit).toHaveBeenCalledWith(transaction, finance, "payments", "verify", paymentId, { success: true, orderId });
  });

  it("propagates a verified-response mismatch without writing an audit or settling locally", async () => {
    state.verify.mockRejectedValueOnce(new DigipayError("VERIFICATION_MISMATCH", "verification"));
    await expect(verifyConsolePayment(paymentId, finance, { trackingCode: "actual-purchase", type: "5" }))
      .rejects.toMatchObject({ reason: "VERIFICATION_MISMATCH" });
    expect(state.audit).not.toHaveBeenCalled();
    expect(state.settle).not.toHaveBeenCalled();
    expect(state.transaction).not.toHaveBeenCalled();
  });

  it.each(["card_to_card", "zarinpal"])("rejects DigiPay fields for a %s attempt", async (provider) => {
    state.payment.provider = provider;
    await expect(verifyConsolePayment(paymentId, finance, { trackingCode: "actual-purchase", type: "0" }))
      .rejects.toMatchObject({ code: "VALIDATION" });
    expect(state.verify).not.toHaveBeenCalled();
    expect(state.settle).not.toHaveBeenCalled();
    expect(state.transaction).not.toHaveBeenCalled();
  });

  it("rejects client-supplied amounts and attempt references before any data access", async () => {
    for (const input of [{ amount: "1" }, { providerId: "other-attempt" }, { orderId }]) {
      await expect(verifyConsolePayment(paymentId, finance, input)).rejects.toMatchObject({ code: "VALIDATION" });
    }
    expect(state.select).not.toHaveBeenCalled();
    expect(state.verify).not.toHaveBeenCalled();
  });

  it("does not reconcile deleted or already resolved attempts", async () => {
    state.payment.deletedAt = new Date();
    await expect(verifyConsolePayment(paymentId, finance, { trackingCode: "actual-purchase", type: "0" })).rejects.toMatchObject({ code: "CONFLICT" });
    state.payment.deletedAt = null;
    state.payment.status = "paid";
    await expect(verifyConsolePayment(paymentId, finance, { trackingCode: "actual-purchase", type: "0" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(state.verify).not.toHaveBeenCalled();
  });
});
