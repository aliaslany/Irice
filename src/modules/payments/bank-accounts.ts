import { and, asc, eq, isNull } from "drizzle-orm";
import type { Database } from "../../db/client";
import { bankAccounts } from "../../db/schema/payment-accounts";
import { createBankAccountSchema, type PublicBankAccount } from "./bank-account-details";

export type { PublicBankAccount } from "./bank-account-details";

/**
 * The first enabled recipient by configured priority is the checkout account.
 * Validate again at the public boundary, including rows written outside admin.
 * Invalid, disabled or deleted details must never become a payable destination.
 */
export async function getActiveBankAccount(client?: Pick<Database, "select">): Promise<PublicBankAccount | null> {
  const reader = client ?? (await import("../../db/client")).db;
  const [row] = await reader.select().from(bankAccounts)
    .where(and(eq(bankAccounts.isActive, true), isNull(bankAccounts.deletedAt)))
    .orderBy(asc(bankAccounts.sortOrder), asc(bankAccounts.createdAt), asc(bankAccounts.id)).limit(1);
  if (!row || !row.isActive || row.deletedAt) return null;
  const result = createBankAccountSchema.safeParse({
    bankName: row.bankName,
    accountHolder: row.accountHolder,
    cardNumber: row.cardNumber,
    iban: row.iban,
    instructions: row.instructions,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  });
  if (!result.success) return null;
  return {
    id: row.id,
    bankName: result.data.bankName,
    accountHolder: result.data.accountHolder,
    cardNumber: result.data.cardNumber,
    iban: result.data.iban ?? null,
    instructions: result.data.instructions ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}
