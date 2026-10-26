import { readFile } from "node:fs/promises";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { db, type Transaction } from "../../db/client";
import { bankAccounts } from "../../db/schema/index";
import { getActiveBankAccount } from "./bank-accounts";

const valid = { bankName: "بانک آزمایشی", accountHolder: "فروشنده آزمایشی", cardNumber: "6000000000000007", iban: "IR220000000000000000000001", isActive: true };

async function isolatedTables(tx: Transaction) {
  for (const table of ["bank_accounts", "payments"]) {
    await tx.execute(sql.raw(`CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING ALL) ON COMMIT DROP`));
  }
}
async function migrate(tx: Transaction) {
  const migration = await readFile(new URL("../../../drizzle/0017_bank_transfer_accounts.sql", import.meta.url), "utf8");
  for (const statement of migration.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.execute(sql.raw(statement));
  }
}

describe("persisted bank recipients", () => {
  it("migrates legacy hardcoded details as disabled and can replay without resurrecting them", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      await migrate(tx);
      const rows = await tx.select().from(bankAccounts);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ cardNumber: "6037997950112233", iban: "IR7201700000001088223344", isActive: false });
      expect(await getActiveBankAccount(tx)).toBeNull();
      await tx.update(bankAccounts).set({ ...valid, deletedAt: new Date() }).where(eq(bankAccounts.id, rows[0]!.id));
      await migrate(tx);
      expect(await tx.select().from(bankAccounts)).toHaveLength(1);
      expect(await getActiveBankAccount(tx)).toBeNull();
    });
  });

  it("selects the configured active priority while ignoring disabled or deleted accounts", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      await tx.insert(bankAccounts).values([
        { ...valid, bankName: "بانک حذف شده", sortOrder: -2, deletedAt: new Date() },
        { ...valid, bankName: "بانک غیرفعال", sortOrder: -1, isActive: false },
        { ...valid, bankName: "بانک دوم", sortOrder: 2 },
        { ...valid, bankName: "بانک انتخاب شده", sortOrder: 1 },
      ]);
      expect(await getActiveBankAccount(tx)).toMatchObject({ bankName: "بانک انتخاب شده", cardNumber: valid.cardNumber });
    });
  });

  it("never overwrites an existing merchant-entered recipient during migration", async () => {
    await db.transaction(async (tx) => {
      await isolatedTables(tx);
      const [row] = await tx.insert(bankAccounts).values({ ...valid, instructions: "یادداشت فروشنده" }).returning();
      await migrate(tx);
      expect(await tx.select().from(bankAccounts)).toHaveLength(1);
      expect(await getActiveBankAccount(tx)).toMatchObject({ id: row!.id, instructions: "یادداشت فروشنده" });
    });
  });
});
