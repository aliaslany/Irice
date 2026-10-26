import { describe, expect, it } from "vitest";
import type { Database } from "../../db/client";
import { getActiveBankAccount } from "./bank-accounts";

const publicDetails = {
  id: "964538b3-0fa9-48ad-b2eb-676ec244c025", bankName: "بانک آزمایشی", accountHolder: "فروشنده آزمایشی",
  cardNumber: "6000000000000007", iban: "IR220000000000000000000001", instructions: "هماهنگی با پشتیبانی",
  isActive: true, sortOrder: 0, createdAt: new Date(), updatedAt: new Date("2026-10-26T00:00:00Z"), deletedAt: null,
};
function reader(rows: unknown[], failure?: Error) {
  return { select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => {
    if (failure) throw failure;
    return rows;
  } }) }) }) }) } as unknown as Pick<Database, "select">;
}

describe("public bank-recipient boundary", () => {
  it("returns only normalized public recipient fields and an explicit version", async () => {
    expect(await getActiveBankAccount(reader([{ ...publicDetails, cardNumber: "۶۰۰۰-۰۰۰۰-۰۰۰۰-۰۰۰۷" }]))).toEqual({
      id: publicDetails.id, bankName: publicDetails.bankName, accountHolder: publicDetails.accountHolder,
      cardNumber: "6000000000000007", iban: publicDetails.iban, instructions: publicDetails.instructions,
      updatedAt: "2026-10-26T00:00:00.000Z",
    });
  });

  it("returns no destination for empty, disabled, deleted or invalid rows", async () => {
    expect(await getActiveBankAccount(reader([]))).toBeNull();
    expect(await getActiveBankAccount(reader([{ ...publicDetails, isActive: false }]))).toBeNull();
    expect(await getActiveBankAccount(reader([{ ...publicDetails, deletedAt: new Date() }]))).toBeNull();
    expect(await getActiveBankAccount(reader([{ ...publicDetails, cardNumber: "6037997950112233" }]))).toBeNull();
  });

  it("does not replace a database failure with hardcoded payment details", async () => {
    await expect(getActiveBankAccount(reader([], new Error("database unavailable")))).rejects.toThrow("database unavailable");
  });
});
