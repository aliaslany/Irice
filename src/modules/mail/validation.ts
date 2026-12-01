import { z } from "zod";
import { DomainError } from "../../globals/errors";
import { PayloadTooLargeError, readJsonWithLimit } from "../../globals/http";

export const createMailboxSchema = z
  .object({
    action: z.literal("create").optional(),
    localPart: z.string().trim().min(1).max(64),
    displayName: z.string().trim().min(1).max(128),
    adminUserId: z.string().uuid().nullable().optional(),
    password: z.string().min(8).max(256).optional(),
    isActive: z.boolean().optional(),
    imapHost: z.string().trim().max(254).nullable().optional(),
    imapPort: z.coerce.number().int().min(1).max(65535).nullable().optional(),
    imapSecure: z.boolean().nullable().optional(),
    smtpHost: z.string().trim().max(254).nullable().optional(),
    smtpPort: z.coerce.number().int().min(1).max(65535).nullable().optional(),
    smtpSecure: z.boolean().nullable().optional(),
  })
  .strict();

export const mailboxCollectionActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("provision_all") }).strict(),
  createMailboxSchema.extend({ action: z.literal("create") }),
]);

export const updateMailboxSchema = z
  .object({
    localPart: z.string().trim().min(1).max(64).optional(),
    displayName: z.string().trim().min(1).max(128).optional(),
    isActive: z.boolean().optional(),
    adminUserId: z.string().uuid().nullable().optional(),
    newPassword: z.string().min(8).max(256).optional(),
    imapHost: z.string().trim().max(254).nullable().optional(),
    imapPort: z.coerce.number().int().min(1).max(65535).nullable().optional(),
    imapSecure: z.boolean().nullable().optional(),
    smtpHost: z.string().trim().max(254).nullable().optional(),
    smtpPort: z.coerce.number().int().min(1).max(65535).nullable().optional(),
    smtpSecure: z.boolean().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "حداقل یک فیلد برای ویرایش نیاز است." });

export const mailboxActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("test") }).strict(),
  z.object({ action: z.literal("sync") }).strict(),
  z.object({ action: z.literal("reset_password"), password: z.string().min(8).max(256).optional() }).strict(),
]);

export const sendMailSchema = z
  .object({
    mailboxId: z.string().uuid(),
    to: z.string().trim().min(3).max(2000),
    cc: z.string().trim().max(2000).optional(),
    subject: z.string().trim().min(1, "موضوع ایمیل را وارد کنید.").max(500),
    textBody: z.string().trim().min(1, "متن ایمیل را وارد کنید.").max(100_000),
    inReplyTo: z.string().trim().max(500).optional(),
  })
  .strict();

export const patchMailMessageSchema = z
  .object({
    mailboxId: z.string().uuid(),
    isRead: z.boolean().optional(),
    isStarred: z.boolean().optional(),
    folder: z.enum(["inbox", "sent", "trash"]).optional(),
  })
  .strict();

export const inboundWebhookSchema = z
  .object({
    fromAddress: z.string().trim().email().max(254),
    fromName: z.string().trim().max(128).optional(),
    toAddress: z.string().trim().email().max(254),
    ccAddresses: z.array(z.string().trim().email().max(254)).max(50).optional(),
    subject: z.string().max(500).optional(),
    textBody: z.string().max(500_000).optional(),
    htmlBody: z.string().max(500_000).optional(),
    messageId: z.string().max(500).optional(),
  })
  .strict();

export async function parseJsonWithLimit<T>(request: Request, schema: z.ZodType<T>, maxBytes = 256 * 1024): Promise<T> {
  let parsedJson: unknown;
  try {
    parsedJson = await readJsonWithLimit(request, maxBytes);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw new DomainError("VALIDATION", "Payload too large", {}, "حجم درخواست بیش از حد مجاز است.");
    }
    throw new DomainError("VALIDATION");
  }
  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    const firstMsg = result.error.issues[0]?.message;
    throw new DomainError("VALIDATION", firstMsg ?? "Validation failed", {}, firstMsg);
  }
  return result.data;
}
