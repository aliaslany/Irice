import { z } from "zod";
import { db } from "../../db/client";
import { wholesaleInquiries, type WholesaleInquiry } from "../../db/schema/index";
import { DomainError } from "../../globals/errors";
import { toPersianDigits } from "../../globals/digits";
import { getStoreSettings } from "../settings/store-settings";
import { sendTelegramMessage } from "../notifications/telegram";
import { ingestInboundEmail } from "../mail/service";
import { SUPPORT_CONTACTS } from "../support/contacts";
import {
  buildWholesaleTelegramLinks,
  normalizeIranianMobile,
  parseWholesaleWeightKg,
  WHOLESALE_MIN_WEIGHT_KG,
  type WholesaleTelegramLinks,
} from "./links";

export const wholesaleInquiryInputSchema = z.object({
  varietyName: z
    .string()
    .trim()
    .min(1, "لطفاً نوع برنج مورد نظر را انتخاب کنید.")
    .max(160, "نام محصول بیش از حد طولانی است."),
  varietySlug: z.string().trim().max(120).nullable().optional(),
  weightKg: z.preprocess(
    (val) => parseWholesaleWeightKg(val) ?? NaN,
    z
      .number({ message: "لطفاً وزن درخواستی را به عدد وارد کنید." })
      .int("وزن باید عدد صحیح (به کیلوگرم) باشد.")
      .min(WHOLESALE_MIN_WEIGHT_KG, `حداقل وزن برای خرید عمده ${toPersianDigits(String(WHOLESALE_MIN_WEIGHT_KG))} کیلوگرم است.`)
      .max(1_000_000, "مقدار وزن واردشده معتبر نیست."),
  ),
  contactName: z
    .string()
    .trim()
    .min(2, "لطفاً نام خود یا نام مجموعه را وارد کنید (حداقل ۲ حرف).")
    .max(120, "نام واردشده بیش از حد طولانی است."),
  mobile: z.preprocess(
    (val) => normalizeIranianMobile(String(val ?? "")),
    z.string().regex(/^09\d{9}$/, "شماره موبایل معتبر نیست (مثال: ۰۹۱۲۳۴۵۶۷۸۹)."),
  ),
  city: z.string().trim().max(80, "نام شهر بیش از حد طولانی است.").nullable().optional(),
  notes: z.string().trim().max(600, "توضیحات نباید بیشتر از ۶۰۰ کاراکتر باشد.").nullable().optional(),
});

export type ValidatedWholesaleInquiry = z.infer<typeof wholesaleInquiryInputSchema>;

function escapeMarkdown(text: string): string {
  return text.replace(/([_*`[\]])/g, "\\$1");
}

async function notifyAdminWholesaleChannels(inquiry: WholesaleInquiry): Promise<void> {
  const weightFa = toPersianDigits(String(inquiry.weightKg));
  const shortRef = inquiry.id.slice(0, 8).toUpperCase();

  const telegramTask = (async () => {
    const settings = await getStoreSettings();
    if (!settings.telegramNotifyEnabled) return;
    const lines = [
      "🏭 *درخواست جدید خرید عمده (بالای ۱۰۰ کیلوگرم)*",
      "",
      `🔖 *کد پیگیری:* \`${shortRef}\``,
      `🌾 *محصول:* ${escapeMarkdown(inquiry.varietyName)}`,
      `⚖️ *وزن درخواستی:* ${weightFa} کیلوگرم`,
      `👤 *نام / مجموعه:* ${escapeMarkdown(inquiry.contactName)}`,
      `📱 *موبایل:* \`${inquiry.mobile}\``,
      ...(inquiry.city ? [`📍 *شهر مقصد:* ${escapeMarkdown(inquiry.city)}`] : []),
      ...(inquiry.notes ? [`📝 *توضیحات:* ${escapeMarkdown(inquiry.notes)}`] : []),
    ];
    await sendTelegramMessage(lines.join("\n"));
  })();

  const mailTask = (async () => {
    const bodyLines = [
      `کد پیگیری: ${shortRef}`,
      `محصول درخواستی: ${inquiry.varietyName}`,
      `وزن درخواستی: ${weightFa} کیلوگرم`,
      `نام / مجموعه: ${inquiry.contactName}`,
      `شماره موبایل: ${inquiry.mobile}`,
      ...(inquiry.city ? [`شهر مقصد: ${inquiry.city}`] : []),
      ...(inquiry.notes ? [`توضیحات: ${inquiry.notes}`] : []),
    ];
    await ingestInboundEmail({
      fromAddress: "wholesale-form@azdast.ir",
      fromName: inquiry.contactName,
      toAddress: SUPPORT_CONTACTS.email,
      subject: `درخواست خرید عمده ${weightFa} کیلو ${inquiry.varietyName}`,
      textBody: bodyLines.join("\n"),
    });
  })();

  await Promise.allSettled([telegramTask, mailTask]);
}

export async function submitWholesaleInquiry(rawInput: unknown): Promise<{
  inquiry: WholesaleInquiry;
  telegram: WholesaleTelegramLinks;
}> {
  const parsed = wholesaleInquiryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new DomainError("VALIDATION", issue?.message ?? "اطلاعات واردشده معتبر نیست.", {
      field: issue?.path?.join(".") || "root",
    });
  }

  const data = parsed.data;
  const [inquiry] = await db
    .insert(wholesaleInquiries)
    .values({
      varietyName: data.varietyName,
      varietySlug: data.varietySlug || null,
      weightKg: data.weightKg,
      contactName: data.contactName,
      mobile: data.mobile,
      city: data.city || null,
      notes: data.notes || null,
      status: "new",
    })
    .returning();

  if (!inquiry) {
    throw new Error("Wholesale inquiry persistence failed");
  }

  // Deliver notifications asynchronously without blocking/failing customer submission.
  await notifyAdminWholesaleChannels(inquiry).catch(() => {});

  return {
    inquiry,
    telegram: buildWholesaleTelegramLinks({
      varietyName: inquiry.varietyName,
      weightKg: inquiry.weightKg,
      contactName: inquiry.contactName,
      mobile: inquiry.mobile,
      city: inquiry.city,
      notes: inquiry.notes,
    }),
  };
}
