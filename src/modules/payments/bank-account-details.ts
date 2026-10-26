import { z } from "zod";
import { toLatinDigits } from "../../globals/digits";

/** Snapshot-safe public information a buyer actually used for a transfer. */
export interface PublicBankAccount {
  id: string;
  bankName: string;
  accountHolder: string;
  cardNumber: string;
  iban: string | null;
  instructions: string | null;
  updatedAt: string;
}

export function normalizeBankNumber(value: string): string {
  return toLatinDigits(value).replace(/[\s\u200c-\u200f\u202a-\u202e\u2066-\u2069–—-]/g, "").toUpperCase();
}

/** Iranian cards use a 16-digit Luhn check digit. */
export function isValidBankCard(value: string): boolean {
  const card = normalizeBankNumber(value);
  if (!/^6\d{15}$/.test(card) || /^(\d)\1{15}$/.test(card)) return false;
  return [...card].reduce((sum, digit, index) => {
    const weighted = Number(digit) * (index % 2 === 0 ? 2 : 1);
    return sum + (weighted > 9 ? weighted - 9 : weighted);
  }, 0) % 10 === 0;
}

/** ISO 13616 / mod-97, with Iran's exact 26-character IBAN length. */
export function isValidIranianIban(value: string): boolean {
  const iban = normalizeBankNumber(value);
  if (!/^IR\d{24}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + "1827" + iban.slice(2, 4);
  let remainder = 0;
  for (const digit of rearranged) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}

export const bankAccountShape = {
  bankName: z.string().trim().min(2, "نام بانک را وارد کنید.").max(160),
  accountHolder: z.string().trim().min(2, "نام صاحب حساب را وارد کنید.").max(160),
  cardNumber: z.string().trim().max(64).transform(normalizeBankNumber),
  iban: z.string().trim().max(64).nullable().optional().transform((value) => value ? normalizeBankNumber(value) || null : null),
  instructions: z.string().trim().max(2000).nullable().optional(),
  isActive: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(-10000).max(10000).default(0),
};

type ActivationFields = { isActive?: boolean | undefined; cardNumber?: string | undefined; iban?: string | null | undefined };
function validateActiveAccount(value: ActivationFields, ctx: z.RefinementCtx): void {
  if (!value.isActive) return;
  if (value.cardNumber !== undefined && !isValidBankCard(value.cardNumber)) {
    ctx.addIssue({ code: "custom", path: ["cardNumber"], message: "برای فعال‌سازی، شماره کارت بانکی معتبرِ ۱۶ رقمی وارد کنید." });
  }
  if (value.iban && !isValidIranianIban(value.iban)) {
    ctx.addIssue({ code: "custom", path: ["iban"], message: "شماره شبای معتبر ایران باید IR و ۲۴ رقم باشد." });
  }
}

export const createBankAccountSchema = z.object(bankAccountShape).strict().superRefine(validateActiveAccount);
/** The admin update service also validates the merged persisted record. */
export const updateBankAccountSchema = z.object(bankAccountShape).partial()
  .extend({ restore: z.boolean().optional() }).strict()
  .refine((value) => Object.keys(value).length > 0)
  .superRefine(validateActiveAccount);
