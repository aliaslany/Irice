import { describe, expect, it } from "vitest";
import { canAdmin, type AdminRole } from "../admin/access";
import {
  createBankAccountSchema, isValidBankCard, isValidIranianIban,
  normalizeBankNumber, updateBankAccountSchema,
} from "./bank-account-details";

// Synthetic checksum fixtures only; never a configured merchant recipient.
const account = { bankName: "بانک آزمایشی", accountHolder: "فروشنده آزمایشی", cardNumber: "6000000000000007", iban: "IR220000000000000000000001", isActive: true };

describe("merchant bank-account validation", () => {
  it("normalizes Persian/Arabic digits and copied bank-number separators", () => {
    expect(normalizeBankNumber("۶۰۰۰-٠٠٠٠ ۰۰۰۰-۰۰۰۷")).toBe(account.cardNumber);
    expect(normalizeBankNumber("ir۲۲ ۰۰۰۰ ۰۰۰۰ ۰۰۰۰ ۰۰۰۰ ۰۰۰۰ ۰۱")).toBe(account.iban);
  });

  it("accepts a checksum-valid Shetab card and rejects corrupted and repeated digits", () => {
    expect(isValidBankCard(account.cardNumber)).toBe(true);
    expect(isValidBankCard("6000000000000008")).toBe(false);
    expect(isValidBankCard("6666666666666666")).toBe(false);
    expect(isValidBankCard("4111111111111111")).toBe(false);
    expect(isValidBankCard("6037997950112233")).toBe(false);
  });

  it("checks exact Iranian IBAN length and mod-97", () => {
    expect(isValidIranianIban(account.iban)).toBe(true);
    expect(isValidIranianIban("IR230000000000000000000001")).toBe(false);
    expect(isValidIranianIban("IR7201700000001088223344")).toBe(false);
    expect(isValidIranianIban("DE89370400440532013000")).toBe(false);
  });

  it("requires a valid card for activation and makes IBAN optional", () => {
    expect(createBankAccountSchema.safeParse(account).success).toBe(true);
    expect(createBankAccountSchema.safeParse({ ...account, iban: null }).success).toBe(true);
    expect(createBankAccountSchema.safeParse({ ...account, cardNumber: "6037997950112233" }).success).toBe(false);
    expect(createBankAccountSchema.safeParse({ ...account, iban: "IR7201700000001088223344" }).success).toBe(false);
  });

  it("preserves invalid legacy details in disabled records until the admin corrects them", () => {
    const legacy = { ...account, cardNumber: "6037997950112233", iban: "IR7201700000001088223344", isActive: false };
    expect(createBankAccountSchema.parse(legacy)).toMatchObject(legacy);
    expect(createBankAccountSchema.safeParse({ ...legacy, isActive: true }).success).toBe(false);
  });

  it("rejects display/read-only fields but permits partial edits for merged validation", () => {
    expect(updateBankAccountSchema.safeParse({ accountHolder: "نام اصلاح شده" }).success).toBe(true);
    expect(updateBankAccountSchema.safeParse({ bankAccountSnapshot: account }).success).toBe(false);
    expect(updateBankAccountSchema.safeParse({ createdAt: "2026-10-26" }).success).toBe(false);
    expect(updateBankAccountSchema.safeParse({}).success).toBe(false);
  });

  it("limits recipient-account administration to the full administrator", () => {
    for (const role of ["content", "orders", "finance"] as AdminRole[]) {
      expect(canAdmin(role, "bank_accounts", "list")).toBe(false);
      expect(canAdmin(role, "bank_accounts", "edit")).toBe(false);
    }
    for (const action of ["list", "show", "create", "edit", "delete"] as const) {
      expect(canAdmin("admin", "bank_accounts", action)).toBe(true);
    }
  });
});
