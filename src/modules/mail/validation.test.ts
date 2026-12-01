import { describe, expect, it } from "vitest";
import { parseEmailAddressList } from "./service";
import { createMailboxSchema, inboundWebhookSchema, mailboxActionSchema, sendMailSchema, updateMailboxSchema } from "./validation";

describe("mail validation & recipient parsing", () => {
  it("parses deduplicated comma/newline separated email lists", () => {
    expect(parseEmailAddressList(" Ali@Example.com, support@azdast.ir ;\n ali@example.com ")).toEqual([
      "ali@example.com",
      "support@azdast.ir",
    ]);
  });

  it("rejects malformed or header-injected recipient emails", () => {
    expect(() => parseEmailAddressList("not-an-email")).toThrow();
    expect(() => parseEmailAddressList("ok@azdast.ir, bad\n@evil.com")).toThrow();
  });

  it("validates sendMailSchema and discriminated mailbox actions cleanly", () => {
    const valid = sendMailSchema.safeParse({
      mailboxId: "11111111-1111-4111-8111-111111111111",
      to: "customer@gmail.com",
      subject: "پاسخ استعلام برنج",
      textBody: "سلام، محموله ارسال شد.",
    });
    expect(valid.success).toBe(true);

    expect(mailboxActionSchema.safeParse({ action: "test" }).success).toBe(true);
    expect(mailboxActionSchema.safeParse({ action: "sync" }).success).toBe(true);
    expect(mailboxActionSchema.safeParse({ action: "unknown" }).success).toBe(false);

    expect(
      inboundWebhookSchema.safeParse({
        fromAddress: "buyer@gmail.com",
        toAddress: "support@azdast.ir",
        subject: "سوال",
        textBody: "سلام",
      }).success,
    ).toBe(true);
  });

  it("validates createMailboxSchema and updateMailboxSchema CRUD fields", () => {
    expect(
      createMailboxSchema.safeParse({
        localPart: "sales",
        displayName: "فروش از دست",
        adminUserId: null,
        isActive: false,
      }).success,
    ).toBe(true);

    expect(
      updateMailboxSchema.safeParse({
        localPart: "mahdi",
        displayName: "مهدی اسلانی",
        adminUserId: "11111111-1111-4111-8111-111111111111",
        isActive: true,
        newPassword: "StrongMailPassword#1",
      }).success,
    ).toBe(true);

    expect(updateMailboxSchema.safeParse({}).success).toBe(false);
    expect(updateMailboxSchema.safeParse({ localPart: "x", unknownField: true }).success).toBe(false);
    expect(updateMailboxSchema.safeParse({ newPassword: "short" }).success).toBe(false);
  });
});
