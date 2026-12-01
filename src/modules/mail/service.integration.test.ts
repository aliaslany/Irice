import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "../../db/client";
import { adminAuditLogs, adminMailboxes, adminUsers, mailMessages } from "../../db/schema/index";
import type { AdminIdentity } from "../admin/access";
import { LEGACY_ADMIN, createAdminAccount, updateAdminAccount } from "../admin/accounts";
import { deleteConsoleRecord, listConsoleRecords } from "../admin/console-data";
import { listOptions } from "../admin/console-validation";
import { verifyDovecotSsha256 } from "./crypto";
import {
  createMailbox,
  deleteMailbox,
  getMailboxClientSetup,
  ingestInboundEmail,
  listAccessibleMailboxes,
  updateMailboxSettings,
} from "./service";

async function resetDb() {
  await db.execute(
    "truncate table mail_messages, admin_mailboxes, admin_audit_logs, admin_login_attempts, admin_users restart identity cascade",
  );
}

beforeEach(resetDb);
afterAll(resetDb);

describe("manager mailbox CRUD service & persistence", () => {
  it("supports full create, read, rename/reassign/toggle/password-rotate, and delete with audit trail", async () => {
    const superAdmin = await createAdminAccount(
      { email: "ceo@example.test", name: "حسین اسلانی", role: "admin", password: "super-admin-password-123" },
      LEGACY_ADMIN,
    );
    const manager = await createAdminAccount(
      { email: "orders@example.test", name: "مهدی اسلانی", role: "orders", password: "orders-admin-password-123" },
      LEGACY_ADMIN,
    );
    const superActor: AdminIdentity = { id: superAdmin.id, name: superAdmin.name, role: "admin" };
    const managerActor: AdminIdentity = { id: manager.id, name: manager.name, role: "orders" };

    // 1. Create manager mailbox & shared mailbox
    const created = await createMailbox(superActor, {
      localPart: "mohammadmehdi.aslanikatouli",
      displayName: "مهدی اسلانی",
      adminUserId: manager.id,
      password: "InitialMailPassword#1",
    });
    expect(created.mailbox.address).toBe("mohammadmehdi.aslanikatouli@azdast.ir");
    expect(created.mailbox.adminUserId).toBe(manager.id);
    expect(created.mailbox.adminUserName).toBe("مهدی اسلانی");
    expect(created.mailbox.isActive).toBe(true);

    const shared = await createMailbox(superActor, {
      localPart: "info",
      displayName: "اطلاعات از دست",
      adminUserId: null,
    });
    expect(shared.mailbox.address).toBe("info@azdast.ir");
    expect(shared.mailbox.adminUserId).toBeNull();

    // Reject duplicate address or unknown adminUserId
    await expect(
      createMailbox(superActor, { localPart: "INFO", displayName: "تکراری" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(
      createMailbox(superActor, { localPart: "ghost", displayName: "ناشناس", adminUserId: randomUUID() }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Non-superadmin cannot create mailboxes
    await expect(
      createMailbox(managerActor, { localPart: "unauthorized", displayName: "غیرمجاز" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 2. Read: superadmin sees all or filtered by adminUserId; manager sees only own active boxes
    const allList = await listAccessibleMailboxes(superActor);
    expect(allList.mailboxes).toHaveLength(2);
    expect(allList.admins.find((a) => a.id === manager.id)?.mailboxCount).toBe(1);

    const filteredList = await listAccessibleMailboxes(superActor, { adminUserId: manager.id });
    expect(filteredList.mailboxes).toHaveLength(1);
    expect(filteredList.mailboxes[0]?.id).toBe(created.mailbox.id);

    const managerList = await listAccessibleMailboxes(managerActor);
    expect(managerList.mailboxes.map((m) => m.address)).toEqual(["mohammadmehdi.aslanikatouli@azdast.ir"]);

    // Ingest an inbound message so message counts & cascade delete are tested
    await ingestInboundEmail({
      fromAddress: "buyer@gmail.com",
      toAddress: created.mailbox.address,
      subject: "استعلام قیمت",
      textBody: "سلام",
    });

    // 3. Update: manager cannot rename/reassign/disable, only own displayName/password
    await expect(
      updateMailboxSettings(managerActor, created.mailbox.id, { localPart: "hacked" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Superadmin renames localPart, updates displayName, rotates password, toggles inactive, reassigns
    const renamed = await updateMailboxSettings(superActor, created.mailbox.id, {
      localPart: "mahdi",
      displayName: "مهدی اسلانی (سفارش‌ها)",
      newPassword: "RotatedPassword#2026",
    });
    expect(renamed.mailbox.localPart).toBe("mahdi");
    expect(renamed.mailbox.address).toBe("mahdi@azdast.ir");
    expect(renamed.mailbox.displayName).toBe("مهدی اسلانی (سفارش‌ها)");
    expect(renamed.mailbox.totalMessages).toBe(1);
    expect(renamed.rotatedPassword).toBe("RotatedPassword#2026");

    // Verify Dovecot SSHA256 hash & AES credentials updated
    const [storedAfterRename] = await db
      .select()
      .from(adminMailboxes)
      .where(eq(adminMailboxes.id, created.mailbox.id));
    expect(verifyDovecotSsha256("RotatedPassword#2026", storedAfterRename!.passwordCrypt)).toBe(true);
    const setup = await getMailboxClientSetup(superActor, created.mailbox.id);
    expect(setup.username).toBe("mahdi@azdast.ir");
    expect(setup.password).toBe("RotatedPassword#2026");

    // Renaming to an existing mailbox address fails with CONFLICT
    await expect(
      updateMailboxSettings(superActor, created.mailbox.id, { localPart: "info" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });

    // Deactivating revokes manager access in listAccessibleMailboxes
    const deactivated = await updateMailboxSettings(superActor, created.mailbox.id, { isActive: false });
    expect(deactivated.mailbox.isActive).toBe(false);
    expect((await listAccessibleMailboxes(managerActor)).mailboxes).toHaveLength(0);

    // Reassign to superAdmin and reactivate
    const reassigned = await updateMailboxSettings(superActor, created.mailbox.id, {
      adminUserId: superAdmin.id,
      isActive: true,
    });
    expect(reassigned.mailbox.adminUserId).toBe(superAdmin.id);
    expect(reassigned.mailbox.adminUserName).toBe("حسین اسلانی");

    // 4. Delete: non-superadmin forbidden; superadmin deletes and cascades mail_messages
    await expect(deleteMailbox(managerActor, shared.mailbox.id)).rejects.toMatchObject({ code: "FORBIDDEN" });

    const delResult = await deleteMailbox(superActor, created.mailbox.id);
    expect(delResult).toEqual({ deleted: true, id: created.mailbox.id, address: "mahdi@azdast.ir" });
    expect(await db.select().from(adminMailboxes).where(eq(adminMailboxes.id, created.mailbox.id))).toHaveLength(0);
    expect(await db.select().from(mailMessages).where(eq(mailMessages.mailboxId, created.mailbox.id))).toHaveLength(0);
    await expect(deleteMailbox(superActor, created.mailbox.id)).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Audit trail recorded without leaking any plaintext secrets
    const audits = await db
      .select()
      .from(adminAuditLogs)
      .where(eq(adminAuditLogs.resource, "mailboxes"))
      .orderBy(asc(adminAuditLogs.createdAt));
    expect(audits.filter((a) => a.action === "create")).toHaveLength(2);
    expect(audits.filter((a) => a.action === "edit")).toHaveLength(3);
    expect(audits.filter((a) => a.action === "delete")).toHaveLength(1);
    expect(audits.some((a) => a.action === "edit" && a.details?.previousAddress === "mohammadmehdi.aslanikatouli@azdast.ir" && a.details?.address === "mahdi@azdast.ir")).toBe(true);
    expect(audits.some((a) => a.action === "delete" && a.details?.address === "mahdi@azdast.ir")).toBe(true);
    expect(JSON.stringify(audits)).not.toMatch(/InitialMailPassword#1|RotatedPassword#2026/);
  });

  it("supports soft-deleting and restoring manager accounts while protecting the last active superadmin", async () => {
    const admin = await createAdminAccount(
      { email: "only-admin@example.test", name: "مدیر اصلی", role: "admin", password: "super-admin-password-123" },
      LEGACY_ADMIN,
    );
    const staff = await createAdminAccount(
      { email: "staff@example.test", name: "همکار", role: "content", password: "staff-admin-password-123" },
      LEGACY_ADMIN,
    );

    // Cannot delete the last active admin
    await expect(deleteConsoleRecord("users", admin.id, LEGACY_ADMIN)).rejects.toMatchObject({ code: "CONFLICT" });

    // Can soft-delete staff and restore them
    await deleteConsoleRecord("users", staff.id, LEGACY_ADMIN);
    const [deletedStaff] = await db.select().from(adminUsers).where(eq(adminUsers.id, staff.id));
    expect(deletedStaff?.deletedAt).not.toBeNull();
    expect(deletedStaff?.isActive).toBe(false);

    const activeUsers = await listConsoleRecords(
      "users",
      listOptions(new URL("https://azdast.ir/api/admin/users"), "users"),
      LEGACY_ADMIN,
    );
    expect(activeUsers.data).toHaveLength(1);

    await updateAdminAccount(staff.id, { restore: true, isActive: true }, LEGACY_ADMIN);
    const [restoredStaff] = await db.select().from(adminUsers).where(eq(adminUsers.id, staff.id));
    expect(restoredStaff?.deletedAt).toBeNull();
    expect(restoredStaff?.isActive).toBe(true);
  });

  it("allows disabling, renaming, and rotating password on a mailbox whose assigned manager was soft-deleted", async () => {
    const admin = await createAdminAccount(
      { email: "super@example.test", name: "مدیر ارشد", role: "admin", password: "super-admin-password-123" },
      LEGACY_ADMIN,
    );
    const departed = await createAdminAccount(
      { email: "departed@example.test", name: "همکار سابق", role: "orders", password: "staff-admin-password-123" },
      LEGACY_ADMIN,
    );
    const superActor: AdminIdentity = { id: admin.id, name: admin.name, role: "admin" };
    const box = await createMailbox(superActor, {
      localPart: "departed",
      displayName: "همکار سابق",
      adminUserId: departed.id,
    });

    await deleteConsoleRecord("users", departed.id, superActor);

    const disabled = await updateMailboxSettings(superActor, box.mailbox.id, {
      isActive: false,
      newPassword: "EmergencyLockPassword#1",
    });
    expect(disabled.mailbox.isActive).toBe(false);
    expect(disabled.mailbox.adminUserName).toBeNull();
    expect(disabled.rotatedPassword).toBe("EmergencyLockPassword#1");

    await expect(
      updateMailboxSettings(superActor, box.mailbox.id, { adminUserId: departed.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
