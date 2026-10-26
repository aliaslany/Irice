import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { adminAuditLogs, bankAccounts } from "../../db/schema/index";
import { LEGACY_ADMIN } from "./accounts";
import { createConsoleBankAccount, deleteConsoleRecord, getConsoleRecord, updateConsoleRecord } from "./console-data";

// Synthetic checksum fixtures; these values must never become merchant settings.
const recipient = {
  bankName: "بانک آزمایش پنل", accountHolder: "فروشنده آزمایشی",
  cardNumber: "6000000000000007", iban: "IR220000000000000000000001", isActive: true,
};
const ownedIds: string[] = [];

afterEach(async () => {
  if (ownedIds.length) {
    await db.delete(adminAuditLogs).where(inArray(adminAuditLogs.recordId, ownedIds));
    await db.delete(bankAccounts).where(inArray(bankAccounts.id, ownedIds));
  }
  ownedIds.length = 0;
});

async function create(input: unknown = recipient) {
  const row = await createConsoleBankAccount(input, LEGACY_ADMIN);
  ownedIds.push(row.id);
  return row;
}

describe("administrator bank-recipient persistence", () => {
  it("validates activation against the persisted legacy card and IBAN, even for an activation-only PATCH", async () => {
    const row = await create({ ...recipient, cardNumber: "6037997950112233", iban: "IR7201700000001088223344", isActive: false });
    await expect(updateConsoleRecord("bank_accounts", row.id, { isActive: true }, LEGACY_ADMIN))
      .rejects.toMatchObject({ code: "VALIDATION" });
    const [unchanged] = await db.select().from(bankAccounts).where(eq(bankAccounts.id, row.id));
    expect(unchanged).toMatchObject({ isActive: false, cardNumber: row.cardNumber, iban: row.iban });
    expect(await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, row.id))).toHaveLength(1);

    const corrected = await updateConsoleRecord("bank_accounts", row.id, {
      cardNumber: "۶۰۰۰-۰۰۰۰-۰۰۰۰-۰۰۰۷", iban: recipient.iban, isActive: true,
    }, LEGACY_ADMIN);
    expect(corrected).toMatchObject({ isActive: true, cardNumber: recipient.cardNumber, iban: recipient.iban });
  });

  it("preserves omitted fields on PATCH and records selected audit metadata rather than banking payloads", async () => {
    const row = await create({ ...recipient, instructions: "راهنمای واریز آزمایشی", sortOrder: 17 });
    await updateConsoleRecord("bank_accounts", row.id, { accountHolder: "نام اصلاح شده" }, LEGACY_ADMIN);
    expect(await getConsoleRecord("bank_accounts", row.id, LEGACY_ADMIN)).toMatchObject({
      accountHolder: "نام اصلاح شده", bankName: recipient.bankName, cardNumber: recipient.cardNumber,
      iban: recipient.iban, instructions: "راهنمای واریز آزمایشی", sortOrder: 17, isActive: true,
    });
    const audits = await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, row.id));
    expect(audits).toHaveLength(2);
    expect(audits.find((entry) => entry.action === "edit")?.details).toEqual({ changedFields: ["accountHolder"], isActive: true });
    expect(JSON.stringify(audits.map((entry) => entry.details))).not.toContain(recipient.cardNumber);
    expect(JSON.stringify(audits.map((entry) => entry.details))).not.toContain(recipient.iban);
    expect(JSON.stringify(audits.map((entry) => entry.details))).not.toContain("نام اصلاح شده");
  });

  it("rejects record identity and historical snapshot injection without changing the recipient", async () => {
    const row = await create();
    for (const payload of [
      { id: randomUUID(), isActive: false },
      { deletedAt: new Date().toISOString() },
      { createdAt: new Date().toISOString() },
      { bankAccountSnapshot: recipient },
    ]) {
      await expect(updateConsoleRecord("bank_accounts", row.id, payload, LEGACY_ADMIN))
        .rejects.toMatchObject({ code: "VALIDATION" });
    }
    // Historical payment destinations are captured by checkout, never edited
    // through the administrator's ordinary payment PATCH endpoint.
    await expect(updateConsoleRecord("payments", randomUUID(), { bankAccountSnapshot: recipient }, LEGACY_ADMIN))
      .rejects.toMatchObject({ code: "VALIDATION" });
    expect(await getConsoleRecord("bank_accounts", row.id, LEGACY_ADMIN)).toMatchObject({
      id: row.id, isActive: true, deletedAt: null, cardNumber: recipient.cardNumber,
    });
    expect(await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, row.id))).toHaveLength(1);
  });

  it("rolls back a recipient change when its administrator audit cannot persist", async () => {
    const row = await create();
    await expect(updateConsoleRecord("bank_accounts", row.id, { isActive: false }, {
      id: randomUUID(), name: "حساب ناموجود", role: "admin",
    })).rejects.toThrow();
    expect(await getConsoleRecord("bank_accounts", row.id, LEGACY_ADMIN)).toMatchObject({ isActive: true });
    expect(await db.select().from(adminAuditLogs).where(eq(adminAuditLogs.recordId, row.id))).toHaveLength(1);
  });

  it("soft-deletes and explicitly restores the same recipient without losing its stored details", async () => {
    const row = await create();
    const removed = await deleteConsoleRecord("bank_accounts", row.id, LEGACY_ADMIN);
    expect(removed.deletedAt).toBeInstanceOf(Date);
    await updateConsoleRecord("bank_accounts", row.id, { restore: true }, LEGACY_ADMIN);
    expect(await getConsoleRecord("bank_accounts", row.id, LEGACY_ADMIN)).toMatchObject({
      id: row.id, deletedAt: null, isActive: true, cardNumber: recipient.cardNumber, iban: recipient.iban,
    });
  });
});
