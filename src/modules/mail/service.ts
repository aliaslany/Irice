import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { ImapFlow } from "imapflow";
import { simpleParser, type AddressObject } from "mailparser";
import nodemailer from "nodemailer";
import { db } from "../../db/client";
import { adminMailboxes, adminUsers, mailMessages, type AdminMailbox, type MailAttachmentMeta, type MailMessage } from "../../db/schema/index";
import { loadEnv } from "../../globals/config";
import { DomainError, isPostgresUniqueViolation } from "../../globals/errors";
import type { AdminIdentity } from "../admin/access";
import { recordAdminAudit } from "../admin/audit";
import {
  buildCorporateAddress,
  decryptMailboxSecret,
  deriveLocalPartCandidate,
  dovecotSsha256Hash,
  encryptMailboxSecret,
  generateMailboxPassword,
  normalizeLocalPart,
  sanitizeEmailHtml,
} from "./crypto";

export type MailFolder = "inbox" | "sent" | "trash";

export interface AdminOwnerSummary {
  name: string;
  email: string;
  role: string;
}

export interface PublicMailbox {
  id: string;
  adminUserId: string | null;
  adminUserName: string | null;
  adminUserEmail: string | null;
  adminUserRole: string | null;
  localPart: string;
  address: string;
  displayName: string;
  isActive: boolean;
  publicHost: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  customImapHost: string | null;
  customImapPort: number | null;
  customImapSecure: boolean | null;
  customSmtpHost: string | null;
  customSmtpPort: number | null;
  customSmtpSecure: boolean | null;
  unreadCount: number;
  totalMessages: number;
  lastSyncedAt: Date | null;
  lastSyncError: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MailboxClientSetup {
  mailboxId: string;
  address: string;
  displayName: string;
  username: string;
  password: string;
  domain: string;
  imap: { host: string; port: number; security: string };
  pop3: { host: string; port: number; security: string };
  smtp: { host: string; portSsl: number; portStartTls: number; security: string };
  serverConnect: { imapHost: string; imapPort: number; smtpHost: string; smtpPort: number };
}

export interface PublicMailMessage {
  id: string;
  mailboxId: string;
  folder: string;
  direction: string;
  messageId: string | null;
  fromAddress: string;
  fromName: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  subject: string;
  snippet: string;
  textBody: string;
  htmlBody: string | null;
  attachmentsMeta: MailAttachmentMeta[];
  inReplyTo: string | null;
  isRead: boolean;
  isStarred: boolean;
  deliveryStatus: string;
  deliveryError: string | null;
  messageDate: Date;
}

function mailEncryptionKey(): string {
  const env = loadEnv();
  return `${env.ADMIN_TOKEN}:${env.SESSION_SECRET ?? ""}`;
}

function resolveTransportConfig(mailbox: AdminMailbox) {
  const env = loadEnv();
  return {
    domain: env.MAIL_DOMAIN,
    publicHost: env.MAIL_PUBLIC_HOST,
    imapHost: mailbox.imapHost?.trim() || env.MAIL_IMAP_HOST,
    imapPort: mailbox.imapPort ?? env.MAIL_IMAP_PORT,
    imapSecure: mailbox.imapSecure ?? env.MAIL_IMAP_SECURE,
    smtpHost: mailbox.smtpHost?.trim() || env.MAIL_SMTP_HOST,
    smtpPort: mailbox.smtpPort ?? env.MAIL_SMTP_PORT,
    smtpSecure: mailbox.smtpSecure ?? env.MAIL_SMTP_SECURE,
  };
}

function toPublicMailbox(
  row: AdminMailbox,
  counts: { unreadCount?: number; totalMessages?: number } = {},
  owner: AdminOwnerSummary | null = null,
): PublicMailbox {
  const env = loadEnv();
  const cfg = resolveTransportConfig(row);
  return {
    id: row.id,
    adminUserId: row.adminUserId,
    adminUserName: owner?.name ?? null,
    adminUserEmail: owner?.email ?? null,
    adminUserRole: owner?.role ?? null,
    localPart: row.localPart,
    address: row.address,
    displayName: row.displayName,
    isActive: row.isActive,
    publicHost: cfg.publicHost,
    imapHost: row.imapHost?.trim() || env.MAIL_PUBLIC_HOST,
    imapPort: cfg.imapPort,
    imapSecure: cfg.imapSecure,
    smtpHost: row.smtpHost?.trim() || env.MAIL_PUBLIC_HOST,
    smtpPort: row.smtpPort ?? 465,
    smtpSecure: row.smtpSecure ?? true,
    customImapHost: row.imapHost,
    customImapPort: row.imapPort,
    customImapSecure: row.imapSecure,
    customSmtpHost: row.smtpHost,
    customSmtpPort: row.smtpPort,
    customSmtpSecure: row.smtpSecure,
    unreadCount: counts.unreadCount ?? 0,
    totalMessages: counts.totalMessages ?? 0,
    lastSyncedAt: row.lastSyncedAt,
    lastSyncError: row.lastSyncError,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toPublicMessage(row: MailMessage): PublicMailMessage {
  return {
    id: row.id,
    mailboxId: row.mailboxId,
    folder: row.folder,
    direction: row.direction,
    messageId: row.messageId,
    fromAddress: row.fromAddress,
    fromName: row.fromName,
    toAddresses: row.toAddresses ?? [],
    ccAddresses: row.ccAddresses ?? [],
    subject: row.subject,
    snippet: row.snippet,
    textBody: row.textBody,
    htmlBody: row.htmlBody ? sanitizeEmailHtml(row.htmlBody) : null,
    attachmentsMeta: row.attachmentsMeta ?? [],
    inReplyTo: row.inReplyTo,
    isRead: row.isRead,
    isStarred: row.isStarred,
    deliveryStatus: row.deliveryStatus,
    deliveryError: row.deliveryError,
    messageDate: row.messageDate,
  };
}

function sanitizeHeaderText(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

const SIMPLE_EMAIL_RE = /^[^\s@<>()\[\]\\,;:\"]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export function parseEmailAddressList(raw: string): string[] {
  const items = raw
    .split(/[,;\n\r]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const valid: string[] = [];
  for (const addr of items) {
    if (!SIMPLE_EMAIL_RE.test(addr) || addr.length > 254) {
      throw new DomainError("VALIDATION", `Invalid email address: ${addr}`, {}, `نشانی ایمیل «${addr}» معتبر نیست.`);
    }
    if (!valid.includes(addr)) valid.push(addr);
  }
  return valid;
}

async function assertMailboxAccess(actor: AdminIdentity, mailboxId: string): Promise<AdminMailbox> {
  const [mailbox] = await db.select().from(adminMailboxes).where(eq(adminMailboxes.id, mailboxId));
  if (!mailbox) {
    throw new DomainError("NOT_FOUND", "Mailbox not found", {}, "صندوق ایمیل مورد نظر یافت نشد.");
  }
  if (actor.role !== "admin" && (!mailbox.isActive || mailbox.adminUserId !== actor.id)) {
    throw new DomainError("FORBIDDEN", "Access to mailbox denied", {}, "شما اجازه دسترسی به این صندوق ایمیل را ندارید.");
  }
  return mailbox;
}

async function findAdminOwner(
  txOrDb: Pick<typeof db, "select">,
  adminUserId: string | null | undefined,
  options: { requireActive?: boolean } = {},
): Promise<AdminOwnerSummary | null> {
  if (!adminUserId) return null;
  const [owner] = await txOrDb
    .select({ name: adminUsers.name, email: adminUsers.email, role: adminUsers.role })
    .from(adminUsers)
    .where(and(eq(adminUsers.id, adminUserId), isNull(adminUsers.deletedAt)))
    .limit(1);
  if (!owner) {
    if (options.requireActive === false) return null;
    throw new DomainError("NOT_FOUND", "Target manager not found", { adminUserId }, "حساب مدیر انتخاب‌شده یافت نشد.");
  }
  return owner;
}

async function getMailboxCounts(mailboxIds: string[]): Promise<Map<string, { unreadCount: number; totalMessages: number }>> {
  const countsMap = new Map<string, { unreadCount: number; totalMessages: number }>();
  if (mailboxIds.length === 0) return countsMap;
  const rows = await db
    .select({
      mailboxId: mailMessages.mailboxId,
      total: sql<number>`count(*)::int`,
      unread: sql<number>`count(*) filter (where ${mailMessages.folder} = 'inbox' and ${mailMessages.isRead} = false)::int`,
    })
    .from(mailMessages)
    .where(inArray(mailMessages.mailboxId, mailboxIds))
    .groupBy(mailMessages.mailboxId);
  for (const r of rows) {
    countsMap.set(r.mailboxId, { unreadCount: r.unread, totalMessages: r.total });
  }
  return countsMap;
}

export async function listAccessibleMailboxes(
  actor: AdminIdentity,
  options: { adminUserId?: string | undefined } = {},
): Promise<{
  mailboxes: PublicMailbox[];
  admins: Array<{ id: string; name: string; email: string; role: string; isActive: boolean; hasMailbox: boolean; mailboxCount: number }>;
  domain: string;
  publicHost: string;
}> {
  if (actor.role !== "admin" && options.adminUserId && options.adminUserId !== actor.id) {
    throw new DomainError("FORBIDDEN", "Access to other manager mailboxes denied");
  }
  const env = loadEnv();
  const rows =
    actor.role === "admin"
      ? await db
          .select()
          .from(adminMailboxes)
          .where(options.adminUserId ? eq(adminMailboxes.adminUserId, options.adminUserId) : undefined)
          .orderBy(adminMailboxes.address)
      : await db
          .select()
          .from(adminMailboxes)
          .where(and(eq(adminMailboxes.adminUserId, actor.id), eq(adminMailboxes.isActive, true)))
          .orderBy(adminMailboxes.address);

  const countsMap = await getMailboxCounts(rows.map((r) => r.id));

  let admins: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    hasMailbox: boolean;
    mailboxCount: number;
  }> = [];
  const ownerMap = new Map<string, AdminOwnerSummary>();

  if (actor.role === "admin") {
    const [allAdmins, assignmentCounts] = await Promise.all([
      db
        .select({
          id: adminUsers.id,
          name: adminUsers.name,
          email: adminUsers.email,
          role: adminUsers.role,
          isActive: adminUsers.isActive,
        })
        .from(adminUsers)
        .where(isNull(adminUsers.deletedAt))
        .orderBy(asc(adminUsers.createdAt)),
      options.adminUserId
        ? db
            .select({
              adminUserId: adminMailboxes.adminUserId,
              cnt: sql<number>`count(*)::int`,
            })
            .from(adminMailboxes)
            .groupBy(adminMailboxes.adminUserId)
        : Promise.resolve(null),
    ]);

    const mailboxCountByAdmin = new Map<string, number>();
    if (assignmentCounts) {
      for (const item of assignmentCounts) {
        if (item.adminUserId) mailboxCountByAdmin.set(item.adminUserId, item.cnt);
      }
    } else {
      for (const box of rows) {
        if (box.adminUserId) {
          mailboxCountByAdmin.set(box.adminUserId, (mailboxCountByAdmin.get(box.adminUserId) ?? 0) + 1);
        }
      }
    }

    for (const a of allAdmins) {
      ownerMap.set(a.id, { name: a.name, email: a.email, role: a.role });
    }
    admins = allAdmins.map((a) => {
      const cnt = mailboxCountByAdmin.get(a.id) ?? 0;
      return {
        ...a,
        hasMailbox: cnt > 0,
        mailboxCount: cnt,
      };
    });
  } else {
    ownerMap.set(actor.id, { name: actor.name, email: "", role: actor.role });
  }

  return {
    mailboxes: rows.map((row) =>
      toPublicMailbox(
        row,
        countsMap.get(row.id) ?? { unreadCount: 0, totalMessages: 0 },
        row.adminUserId ? ownerMap.get(row.adminUserId) ?? null : null,
      ),
    ),
    admins,
    domain: env.MAIL_DOMAIN,
    publicHost: env.MAIL_PUBLIC_HOST,
  };
}

export async function getMailboxClientSetup(actor: AdminIdentity, mailboxId: string): Promise<MailboxClientSetup> {
  const mailbox = await assertMailboxAccess(actor, mailboxId);
  const cfg = resolveTransportConfig(mailbox);
  const password = decryptMailboxSecret(mailbox.encryptedAppPassword, mailEncryptionKey());
  return {
    mailboxId: mailbox.id,
    address: mailbox.address,
    displayName: mailbox.displayName,
    username: mailbox.address,
    password,
    domain: cfg.domain,
    imap: { host: mailbox.imapHost?.trim() || cfg.publicHost, port: cfg.imapPort, security: cfg.imapSecure ? "SSL/TLS" : "STARTTLS" },
    pop3: { host: mailbox.imapHost?.trim() || cfg.publicHost, port: 995, security: "SSL/TLS" },
    smtp: { host: mailbox.smtpHost?.trim() || cfg.publicHost, portSsl: 465, portStartTls: 587, security: "SSL/TLS (465) یا STARTTLS (587)" },
    serverConnect: {
      imapHost: cfg.imapHost,
      imapPort: cfg.imapPort,
      smtpHost: cfg.smtpHost,
      smtpPort: cfg.smtpPort,
    },
  };
}

export async function createMailbox(
  actor: AdminIdentity,
  input: {
    localPart: string;
    displayName: string;
    adminUserId?: string | null | undefined;
    password?: string | undefined;
    isActive?: boolean | undefined;
    imapHost?: string | null | undefined;
    imapPort?: number | null | undefined;
    imapSecure?: boolean | null | undefined;
    smtpHost?: string | null | undefined;
    smtpPort?: number | null | undefined;
    smtpSecure?: boolean | null | undefined;
  },
): Promise<{ mailbox: PublicMailbox; initialPassword: string }> {
  if (actor.role !== "admin") {
    throw new DomainError("FORBIDDEN", "Only super admins can create mailboxes");
  }
  const env = loadEnv();
  const localPart = normalizeLocalPart(input.localPart);
  const address = buildCorporateAddress(localPart, env.MAIL_DOMAIN);
  const displayName = sanitizeHeaderText(input.displayName) || address;
  const plainPassword = input.password?.trim() ? input.password.trim() : generateMailboxPassword();

  const passwordCrypt = dovecotSsha256Hash(plainPassword);
  const encryptedAppPassword = encryptMailboxSecret(plainPassword, mailEncryptionKey());

  try {
    return await db.transaction(async (tx) => {
      const owner = await findAdminOwner(tx, input.adminUserId);
      const [existing] = await tx.select().from(adminMailboxes).where(eq(adminMailboxes.address, address));
      if (existing) {
        throw new DomainError("CONFLICT", "Mailbox address already exists", { address }, `ایمیل سازمانی ${address} قبلاً ثبت شده است.`);
      }

      const [created] = await tx
        .insert(adminMailboxes)
        .values({
          adminUserId: input.adminUserId ?? null,
          localPart,
          address,
          displayName,
          passwordCrypt,
          encryptedAppPassword,
          imapHost: input.imapHost?.trim() || null,
          imapPort: input.imapPort ?? null,
          imapSecure: input.imapSecure ?? null,
          smtpHost: input.smtpHost?.trim() || null,
          smtpPort: input.smtpPort ?? null,
          smtpSecure: input.smtpSecure ?? null,
          isActive: input.isActive ?? true,
        })
        .returning();

      if (!created) throw new Error("Failed to insert admin_mailbox");
      await recordAdminAudit(tx, actor, "mailboxes", "create", created.id, {
        address: created.address,
        adminUserId: created.adminUserId,
        isActive: created.isActive,
      });
      return {
        mailbox: toPublicMailbox(created, { unreadCount: 0, totalMessages: 0 }, owner),
        initialPassword: plainPassword,
      };
    });
  } catch (error) {
    if (isPostgresUniqueViolation(error)) {
      throw new DomainError("CONFLICT", "Mailbox address already exists", { address }, `ایمیل سازمانی ${address} قبلاً ثبت شده است.`);
    }
    throw error;
  }
}

export async function provisionMailboxesForAllAdmins(actor: AdminIdentity): Promise<{
  created: Array<{ address: string; displayName: string; initialPassword: string }>;
  existingCount: number;
}> {
  if (actor.role !== "admin") {
    throw new DomainError("FORBIDDEN", "Only super admins can provision mailboxes");
  }
  const env = loadEnv();
  const [admins, existingMailboxes] = await Promise.all([
    db.select().from(adminUsers).where(and(eq(adminUsers.isActive, true), isNull(adminUsers.deletedAt))),
    db.select().from(adminMailboxes),
  ]);

  const usedAddresses = new Set(existingMailboxes.map((m) => m.address.toLowerCase()));
  const assignedAdmins = new Set(existingMailboxes.map((m) => m.adminUserId).filter(Boolean));
  const created: Array<{ address: string; displayName: string; initialPassword: string }> = [];

  for (const admin of admins) {
    if (assignedAdmins.has(admin.id)) continue;
    const baseLocal = deriveLocalPartCandidate(admin.email, admin.role);
    let candidate = baseLocal;
    let suffix = 1;
    while (usedAddresses.has(buildCorporateAddress(candidate, env.MAIL_DOMAIN))) {
      candidate = `${baseLocal}${suffix++}`;
    }
    const res = await createMailbox(actor, {
      localPart: candidate,
      displayName: admin.name,
      adminUserId: admin.id,
    });
    usedAddresses.add(res.mailbox.address);
    created.push({ address: res.mailbox.address, displayName: res.mailbox.displayName, initialPassword: res.initialPassword });
  }

  // Also ensure core organizational role boxes exist on initial setup
  const sharedDefaults: Array<{ local: string; name: string }> = [
    { local: "info", name: "اطلاعات و ارتباطات از دست" },
    { local: "support", name: "پشتیبانی مشتریان از دست" },
  ];
  for (const shared of sharedDefaults) {
    const addr = buildCorporateAddress(shared.local, env.MAIL_DOMAIN);
    if (!usedAddresses.has(addr)) {
      const res = await createMailbox(actor, {
        localPart: shared.local,
        displayName: shared.name,
        adminUserId: null,
      });
      usedAddresses.add(res.mailbox.address);
      created.push({ address: res.mailbox.address, displayName: res.mailbox.displayName, initialPassword: res.initialPassword });
    }
  }

  return { created, existingCount: existingMailboxes.length };
}

export async function updateMailboxSettings(
  actor: AdminIdentity,
  mailboxId: string,
  input: {
    localPart?: string | undefined;
    displayName?: string | undefined;
    isActive?: boolean | undefined;
    adminUserId?: string | null | undefined;
    newPassword?: string | undefined;
    imapHost?: string | null | undefined;
    imapPort?: number | null | undefined;
    imapSecure?: boolean | null | undefined;
    smtpHost?: string | null | undefined;
    smtpPort?: number | null | undefined;
    smtpSecure?: boolean | null | undefined;
  },
): Promise<{ mailbox: PublicMailbox; rotatedPassword?: string | undefined }> {
  const existing = await assertMailboxAccess(actor, mailboxId);

  const hasSuperAdminOnlyFields =
    input.localPart !== undefined ||
    input.isActive !== undefined ||
    input.adminUserId !== undefined ||
    input.imapHost !== undefined ||
    input.imapPort !== undefined ||
    input.imapSecure !== undefined ||
    input.smtpHost !== undefined ||
    input.smtpPort !== undefined ||
    input.smtpSecure !== undefined;

  if (actor.role !== "admin" && hasSuperAdminOnlyFields) {
    throw new DomainError("FORBIDDEN", "Only super admins can modify mailbox identity, assignment, status, or transport");
  }

  const env = loadEnv();
  let nextLocalPart: string | undefined;
  let nextAddress: string | undefined;
  if (actor.role === "admin" && input.localPart !== undefined) {
    nextLocalPart = normalizeLocalPart(input.localPart);
    nextAddress = buildCorporateAddress(nextLocalPart, env.MAIL_DOMAIN);
    if (nextAddress !== existing.address && existing.isActive) {
      // Pull recent messages from Dovecot Maildir into mail_messages before switching local_part
      await syncMailboxFromImap(actor, mailboxId).catch(() => {});
    }
  }

  const updates: Partial<typeof adminMailboxes.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (nextLocalPart !== undefined && nextAddress !== undefined && nextAddress !== existing.address) {
    updates.localPart = nextLocalPart;
    updates.address = nextAddress;
    updates.lastSyncError = null;
  }

  if (input.displayName !== undefined) {
    updates.displayName = sanitizeHeaderText(input.displayName) || existing.displayName;
  }
  if (actor.role === "admin") {
    if (input.isActive !== undefined) updates.isActive = input.isActive;
    if (input.adminUserId !== undefined) updates.adminUserId = input.adminUserId;
    if (input.imapHost !== undefined) updates.imapHost = input.imapHost?.trim() || null;
    if (input.imapPort !== undefined) updates.imapPort = input.imapPort;
    if (input.imapSecure !== undefined) updates.imapSecure = input.imapSecure;
    if (input.smtpHost !== undefined) updates.smtpHost = input.smtpHost?.trim() || null;
    if (input.smtpPort !== undefined) updates.smtpPort = input.smtpPort;
    if (input.smtpSecure !== undefined) updates.smtpSecure = input.smtpSecure;
  }

  let rotatedPassword: string | undefined;
  if (input.newPassword !== undefined) {
    const pw = input.newPassword.trim() || generateMailboxPassword();
    updates.passwordCrypt = dovecotSsha256Hash(pw);
    updates.encryptedAppPassword = encryptMailboxSecret(pw, mailEncryptionKey());
    rotatedPassword = pw;
  }

  try {
    const updated = await db.transaction(async (tx) => {
      if (updates.address) {
        const [conflict] = await tx
          .select({ id: adminMailboxes.id })
          .from(adminMailboxes)
          .where(and(eq(adminMailboxes.address, updates.address), ne(adminMailboxes.id, mailboxId)));
        if (conflict) {
          throw new DomainError(
            "CONFLICT",
            "Mailbox address already exists",
            { address: updates.address },
            `ایمیل سازمانی ${updates.address} قبلاً ثبت شده است.`,
          );
        }
      }

      const reassigningOwner = updates.adminUserId !== undefined;
      const targetAdminId = reassigningOwner ? updates.adminUserId : existing.adminUserId;
      const owner = await findAdminOwner(tx, targetAdminId, { requireActive: reassigningOwner });

      const [row] = await tx
        .update(adminMailboxes)
        .set(updates)
        .where(eq(adminMailboxes.id, mailboxId))
        .returning();

      if (!row) throw new DomainError("NOT_FOUND", "Mailbox not found", {}, "صندوق ایمیل مورد نظر یافت نشد.");

      const changedFields = Object.keys(input).filter(
        (key) => key !== "newPassword" && (input as Record<string, unknown>)[key] !== undefined,
      );
      await recordAdminAudit(tx, actor, "mailboxes", "edit", row.id, {
        address: row.address,
        ...(existing.address !== row.address ? { previousAddress: existing.address } : {}),
        changedFields,
        passwordRotated: Boolean(rotatedPassword),
        isActive: row.isActive,
        adminUserId: row.adminUserId,
      });

      return { row, owner };
    });

    const countsMap = await getMailboxCounts([updated.row.id]);
    return {
      mailbox: toPublicMailbox(
        updated.row,
        countsMap.get(updated.row.id) ?? { unreadCount: 0, totalMessages: 0 },
        updated.owner,
      ),
      rotatedPassword,
    };
  } catch (error) {
    if (isPostgresUniqueViolation(error)) {
      throw new DomainError(
        "CONFLICT",
        "Mailbox address already exists",
        { address: nextAddress ?? existing.address },
        `ایمیل سازمانی ${nextAddress ?? existing.address} قبلاً ثبت شده است.`,
      );
    }
    throw error;
  }
}

export async function deleteMailbox(
  actor: AdminIdentity,
  mailboxId: string,
): Promise<{ deleted: true; id: string; address: string }> {
  if (actor.role !== "admin") {
    throw new DomainError("FORBIDDEN", "Only super admins can delete mailboxes");
  }

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(adminMailboxes)
      .where(eq(adminMailboxes.id, mailboxId))
      .for("update");
    if (!existing) {
      throw new DomainError("NOT_FOUND", "Mailbox not found", {}, "صندوق ایمیل مورد نظر یافت نشد.");
    }

    await tx.delete(adminMailboxes).where(eq(adminMailboxes.id, mailboxId));
    await recordAdminAudit(tx, actor, "mailboxes", "delete", existing.id, {
      address: existing.address,
      adminUserId: existing.adminUserId,
    });

    return { deleted: true as const, id: existing.id, address: existing.address };
  });
}

export async function listMailboxMessages(
  actor: AdminIdentity,
  mailboxId: string,
  folder: MailFolder = "inbox",
  searchQuery?: string,
): Promise<{
  messages: PublicMailMessage[];
  counts: { inboxUnread: number; inboxTotal: number; sentTotal: number; trashTotal: number };
}> {
  await assertMailboxAccess(actor, mailboxId);

  const conditions = [eq(mailMessages.mailboxId, mailboxId), eq(mailMessages.folder, folder)];
  if (searchQuery && searchQuery.trim()) {
    const q = `%${searchQuery.trim()}%`;
    conditions.push(
      or(
        ilike(mailMessages.subject, q),
        ilike(mailMessages.fromAddress, q),
        ilike(mailMessages.fromName, q),
        ilike(mailMessages.textBody, q),
      )!,
    );
  }

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(mailMessages)
      .where(and(...conditions))
      .orderBy(desc(mailMessages.messageDate), desc(mailMessages.createdAt))
      .limit(100),
    db
      .select({
        folder: mailMessages.folder,
        isRead: mailMessages.isRead,
        cnt: sql<number>`count(*)::int`,
      })
      .from(mailMessages)
      .where(eq(mailMessages.mailboxId, mailboxId))
      .groupBy(mailMessages.folder, mailMessages.isRead),
  ]);

  let inboxUnread = 0;
  let inboxTotal = 0;
  let sentTotal = 0;
  let trashTotal = 0;
  for (const r of countRows) {
    if (r.folder === "inbox") {
      inboxTotal += r.cnt;
      if (!r.isRead) inboxUnread += r.cnt;
    } else if (r.folder === "sent") {
      sentTotal += r.cnt;
    } else if (r.folder === "trash") {
      trashTotal += r.cnt;
    }
  }

  return {
    messages: rows.map(toPublicMessage),
    counts: { inboxUnread, inboxTotal, sentTotal, trashTotal },
  };
}

export async function readMailboxMessage(
  actor: AdminIdentity,
  mailboxId: string,
  messageDbId: string,
): Promise<PublicMailMessage> {
  await assertMailboxAccess(actor, mailboxId);
  const [msg] = await db
    .select()
    .from(mailMessages)
    .where(and(eq(mailMessages.id, messageDbId), eq(mailMessages.mailboxId, mailboxId)));
  if (!msg) {
    throw new DomainError("NOT_FOUND", "Message not found", {}, "ایمیل مورد نظر یافت نشد.");
  }
  if (!msg.isRead) {
    await db.update(mailMessages).set({ isRead: true }).where(eq(mailMessages.id, msg.id));
    return toPublicMessage({ ...msg, isRead: true });
  }
  return toPublicMessage(msg);
}

export async function updateMessageState(
  actor: AdminIdentity,
  mailboxId: string,
  messageDbId: string,
  patch: { isRead?: boolean | undefined; isStarred?: boolean | undefined; folder?: MailFolder | undefined },
): Promise<{ deleted?: boolean; message?: PublicMailMessage }> {
  await assertMailboxAccess(actor, mailboxId);
  const [existing] = await db
    .select()
    .from(mailMessages)
    .where(and(eq(mailMessages.id, messageDbId), eq(mailMessages.mailboxId, mailboxId)));
  if (!existing) throw new DomainError("NOT_FOUND");

  if (patch.folder === "trash" && existing.folder === "trash") {
    await db.delete(mailMessages).where(eq(mailMessages.id, existing.id));
    return { deleted: true };
  }

  const [updated] = await db
    .update(mailMessages)
    .set({
      ...(patch.isRead !== undefined ? { isRead: patch.isRead } : {}),
      ...(patch.isStarred !== undefined ? { isStarred: patch.isStarred } : {}),
      ...(patch.folder !== undefined ? { folder: patch.folder } : {}),
    })
    .where(eq(mailMessages.id, existing.id))
    .returning();

  return updated ? { message: toPublicMessage(updated) } : { deleted: true };
}

function buildTlsOptions(host: string, publicHost: string) {
  const isLoopback = host === "127.0.0.1" || host === "localhost" || host === "::1";
  return {
    servername: publicHost,
    ...(isLoopback ? { rejectUnauthorized: false } : {}),
  };
}

function extractAddresses(obj: AddressObject | AddressObject[] | undefined): string[] {
  if (!obj) return [];
  const list = Array.isArray(obj) ? obj : [obj];
  const addrs: string[] = [];
  for (const item of list) {
    for (const v of item.value ?? []) {
      if (v.address) addrs.push(v.address.toLowerCase());
    }
  }
  return addrs;
}

export async function syncMailboxFromImap(
  actor: AdminIdentity,
  mailboxId: string,
): Promise<{ syncedCount: number; error?: string | undefined }> {
  const mailbox = await assertMailboxAccess(actor, mailboxId);
  const cfg = resolveTransportConfig(mailbox);
  const password = decryptMailboxSecret(mailbox.encryptedAppPassword, mailEncryptionKey());

  const client = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapSecure,
    auth: { user: mailbox.address, pass: password },
    tls: buildTlsOptions(cfg.imapHost, cfg.publicHost),
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    logger: false,
  });

  let syncedCount = 0;
  try {
    await client.connect();
    const listBoxes = await client.list();
    const targets: Array<{ remotePath: string; localFolder: MailFolder; direction: "inbound" | "outbound" }> = [
      { remotePath: "INBOX", localFolder: "inbox", direction: "inbound" },
    ];
    const sentBox = listBoxes.find(
      (b) => b.specialUse === "\\Sent" || ["sent", "sent items", "sent messages"].includes(b.name.toLowerCase()),
    );
    if (sentBox) {
      targets.push({ remotePath: sentBox.path, localFolder: "sent", direction: "outbound" });
    }

    for (const target of targets) {
      const lock = await client.getMailboxLock(target.remotePath);
      try {
        const total = client.mailbox && typeof client.mailbox !== "boolean" ? client.mailbox.exists : 0;
        if (total === 0) continue;
        const startSeq = Math.max(1, total - 49);
        const fetched = await client.fetchAll(`${startSeq}:*`, {
          uid: true,
          flags: true,
          source: true,
          internalDate: true,
        });

        for (const msg of fetched) {
          if (!msg.source) continue;
          const parsed = await simpleParser(msg.source);
          const msgId = (parsed.messageId?.trim() || `imap:${target.localFolder}:${msg.uid}`).slice(0, 500);
          const fromFirst = parsed.from?.value?.[0];
          const fromAddr = (fromFirst?.address || mailbox.address).toLowerCase().slice(0, 254);
          const fromName = fromFirst?.name?.trim()?.slice(0, 128) || null;
          const toAddrs = extractAddresses(parsed.to);
          const ccAddrs = extractAddresses(parsed.cc);
          const textBody = parsed.text || "";
          const htmlBody = typeof parsed.html === "string" ? sanitizeEmailHtml(parsed.html) : null;
          const subject = sanitizeHeaderText(parsed.subject || "(بدون موضوع)").slice(0, 490);
          const snippet = textBody.replace(/\s+/g, " ").trim().slice(0, 280);
          const isSeen = msg.flags?.has("\\Seen") ?? false;
          const attachmentsMeta: MailAttachmentMeta[] = (parsed.attachments ?? []).map((att) => ({
            filename: att.filename || "attachment",
            contentType: att.contentType || "application/octet-stream",
            size: att.size || 0,
          }));
          const dateVal = parsed.date ?? (msg.internalDate instanceof Date ? msg.internalDate : new Date());

          const inserted = await db
            .insert(mailMessages)
            .values({
              mailboxId: mailbox.id,
              folder: target.localFolder,
              direction: target.direction,
              messageId: msgId,
              imapUid: msg.uid,
              fromAddress: fromAddr,
              fromName,
              toAddresses: toAddrs,
              ccAddresses: ccAddrs,
              subject,
              snippet,
              textBody,
              htmlBody,
              attachmentsMeta,
              inReplyTo: parsed.inReplyTo?.slice(0, 500) ?? null,
              isRead: target.localFolder === "sent" ? true : isSeen,
              deliveryStatus: target.direction === "outbound" ? "sent" : "received",
              messageDate: dateVal,
            })
            .onConflictDoNothing()
            .returning({ id: mailMessages.id });

          if (inserted.length > 0) syncedCount += 1;
        }
      } finally {
        lock.release();
      }
    }

    await db
      .update(adminMailboxes)
      .set({ lastSyncedAt: new Date(), lastSyncError: null, updatedAt: new Date() })
      .where(eq(adminMailboxes.id, mailbox.id));

    return { syncedCount };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendly =
      rawMsg.includes("ECONNREFUSED") || rawMsg.includes("ETIMEDOUT") || rawMsg.includes("timeout")
        ? `سرور IMAP در ${cfg.imapHost}:${cfg.imapPort} در دسترس نیست. لطفاً اسکریپت deploy/setup-mail.sh را روی سرور اجرا کنید یا هاست IMAP را بررسی نمایید.`
        : `خطای همگام‌سازی IMAP: ${rawMsg}`;
    await db
      .update(adminMailboxes)
      .set({ lastSyncError: friendly, updatedAt: new Date() })
      .where(eq(adminMailboxes.id, mailbox.id));
    return { syncedCount, error: friendly };
  } finally {
    await client.logout().catch(() => client.close());
  }
}

export async function sendCorporateEmail(
  actor: AdminIdentity,
  mailboxId: string,
  input: {
    to: string;
    cc?: string | undefined;
    subject: string;
    textBody: string;
    inReplyTo?: string | undefined;
  },
): Promise<{
  sentMessage: PublicMailMessage;
  deliveryStatus: "sent" | "local_delivered" | "failed";
  warning?: string | undefined;
}> {
  const mailbox = await assertMailboxAccess(actor, mailboxId);
  if (!mailbox.isActive) {
    throw new DomainError("FORBIDDEN", "Mailbox is disabled", {}, "این صندوق ایمیل غیرفعال است.");
  }

  const toAddresses = parseEmailAddressList(input.to);
  if (toAddresses.length === 0) {
    throw new DomainError("VALIDATION", "Recipient required", {}, "لطفاً حداقل یک گیرنده معتبر وارد نمایید.");
  }
  const ccAddresses = input.cc?.trim() ? parseEmailAddressList(input.cc) : [];
  const subject = sanitizeHeaderText(input.subject);
  if (!subject) {
    throw new DomainError("VALIDATION", "Subject required", {}, "موضوع ایمیل نمی‌تواند خالی باشد.");
  }

  const cfg = resolveTransportConfig(mailbox);
  const messageId = `<${randomUUID()}@${cfg.domain}>`;
  const textBody = input.textBody.trim();
  const snippet = textBody.replace(/\s+/g, " ").slice(0, 280);
  const escapedHtml = textBody
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br />");
  const htmlBody = `<div dir="auto" style="font-family: Tahoma, Arial, sans-serif; line-height: 1.7; font-size: 14px;">${escapedHtml}</div>`;

  const allRecipients = [...new Set([...toAddresses, ...ccAddresses])];
  const localRecipients = await db
    .select()
    .from(adminMailboxes)
    .where(and(inArray(adminMailboxes.address, allRecipients), eq(adminMailboxes.isActive, true)));
  const localMap = new Map(localRecipients.map((r) => [r.address.toLowerCase(), r]));
  const hasExternalRecipients = allRecipients.some((addr) => !localMap.has(addr));

  // 1. Instant local delivery to any internal @azdast.ir admin mailboxes
  for (const recipientBox of localRecipients) {
    await db
      .insert(mailMessages)
      .values({
        mailboxId: recipientBox.id,
        folder: "inbox",
        direction: "inbound",
        messageId,
        fromAddress: mailbox.address,
        fromName: mailbox.displayName,
        toAddresses,
        ccAddresses,
        subject,
        snippet,
        textBody,
        htmlBody,
        inReplyTo: input.inReplyTo ?? null,
        isRead: false,
        deliveryStatus: "received",
        messageDate: new Date(),
      })
      .onConflictDoNothing();
  }

  // 2. Attempt real SMTP dispatch via Postfix / configured SMTP relay
  const password = decryptMailboxSecret(mailbox.encryptedAppPassword, mailEncryptionKey());
  let deliveryStatus: "sent" | "local_delivered" | "failed" = "sent";
  let warning: string | undefined;
  let deliveryError: string | null = null;

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: { user: mailbox.address, pass: password },
      tls: buildTlsOptions(cfg.smtpHost, cfg.publicHost),
      connectionTimeout: 9000,
      greetingTimeout: 9000,
      socketTimeout: 15000,
    });

    await transporter.sendMail({
      messageId,
      from: `"${mailbox.displayName}" <${mailbox.address}>`,
      to: toAddresses.join(", "),
      ...(ccAddresses.length > 0 ? { cc: ccAddresses.join(", ") } : {}),
      subject,
      text: textBody,
      html: htmlBody,
      ...(input.inReplyTo ? { inReplyTo: input.inReplyTo, references: input.inReplyTo } : {}),
    });
    deliveryStatus = "sent";
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (!hasExternalRecipients && localRecipients.length > 0) {
      deliveryStatus = "local_delivered";
      warning = "ایمیل به صورت آنی درون سیستم به صندوق مدیر(های) مقصد تحویل داده شد (سرویس SMTP محلی هنوز نصب نشده است).";
    } else {
      deliveryStatus = "failed";
      deliveryError = errMsg;
      warning = `ارسال به سرورهای خارجی از طریق SMTP (${cfg.smtpHost}:${cfg.smtpPort}) انجام نشد: ${errMsg}. برای ارسال به Gmail/خارج از سایت، نصب Postfix/Dovecot روی سرور (deploy/setup-mail.sh) و ثبت رکوردهای DNS لازم است.`;
    }
  }

  const [savedSent] = await db
    .insert(mailMessages)
    .values({
      mailboxId: mailbox.id,
      folder: "sent",
      direction: "outbound",
      messageId,
      fromAddress: mailbox.address,
      fromName: mailbox.displayName,
      toAddresses,
      ccAddresses,
      subject,
      snippet,
      textBody,
      htmlBody,
      inReplyTo: input.inReplyTo ?? null,
      isRead: true,
      deliveryStatus,
      deliveryError,
      messageDate: new Date(),
    })
    .returning();

  if (!savedSent) throw new Error("Failed to save sent mail record");
  return {
    sentMessage: toPublicMessage(savedSent),
    deliveryStatus,
    ...(warning ? { warning } : {}),
  };
}

export async function testMailboxConnectivity(
  actor: AdminIdentity,
  mailboxId: string,
): Promise<{
  imap: { ok: boolean; latencyMs: number; message: string };
  smtp: { ok: boolean; latencyMs: number; message: string };
}> {
  const mailbox = await assertMailboxAccess(actor, mailboxId);
  const cfg = resolveTransportConfig(mailbox);
  const password = decryptMailboxSecret(mailbox.encryptedAppPassword, mailEncryptionKey());

  // 1. Test IMAP
  const tImapStart = Date.now();
  let imapResult: { ok: boolean; latencyMs: number; message: string };
  const imapClient = new ImapFlow({
    host: cfg.imapHost,
    port: cfg.imapPort,
    secure: cfg.imapSecure,
    auth: { user: mailbox.address, pass: password },
    tls: buildTlsOptions(cfg.imapHost, cfg.publicHost),
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    logger: false,
  });
  try {
    await imapClient.connect();
    await imapClient.logout().catch(() => {});
    imapResult = {
      ok: true,
      latencyMs: Date.now() - tImapStart,
      message: `اتصال IMAP روی ${cfg.imapHost}:${cfg.imapPort} با موفقیت برقرار و احراز هویت تأیید شد.`,
    };
  } catch (err) {
    imapResult = {
      ok: false,
      latencyMs: Date.now() - tImapStart,
      message: err instanceof Error ? err.message : String(err),
    };
  } finally {
    imapClient.close();
  }

  // 2. Test SMTP
  const tSmtpStart = Date.now();
  let smtpResult: { ok: boolean; latencyMs: number; message: string };
  try {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: { user: mailbox.address, pass: password },
      tls: buildTlsOptions(cfg.smtpHost, cfg.publicHost),
      connectionTimeout: 6000,
      greetingTimeout: 6000,
    });
    await transporter.verify();
    smtpResult = {
      ok: true,
      latencyMs: Date.now() - tSmtpStart,
      message: `اتصال SMTP روی ${cfg.smtpHost}:${cfg.smtpPort} با موفقیت تأیید شد.`,
    };
  } catch (err) {
    smtpResult = {
      ok: false,
      latencyMs: Date.now() - tSmtpStart,
      message: err instanceof Error ? err.message : String(err),
    };
  }

  return { imap: imapResult, smtp: smtpResult };
}

export async function ingestInboundEmail(input: {
  fromAddress: string;
  fromName?: string | undefined;
  toAddress: string;
  ccAddresses?: string[] | undefined;
  subject?: string | undefined;
  textBody?: string | undefined;
  htmlBody?: string | undefined;
  messageId?: string | undefined;
}): Promise<{ delivered: boolean; mailboxId?: string }> {
  const targetAddr = input.toAddress.trim().toLowerCase();
  const [mailbox] = await db
    .select()
    .from(adminMailboxes)
    .where(and(eq(adminMailboxes.address, targetAddr), eq(adminMailboxes.isActive, true)));
  if (!mailbox) return { delivered: false };

  const textBody = input.textBody || "";
  const htmlBody = input.htmlBody ? sanitizeEmailHtml(input.htmlBody) : null;
  const msgId = (input.messageId?.trim() || `<webhook-${randomUUID()}@${loadEnv().MAIL_DOMAIN}>`).slice(0, 500);
  const subject = sanitizeHeaderText(input.subject || "(بدون موضوع)").slice(0, 490);
  const snippet = textBody.replace(/\s+/g, " ").trim().slice(0, 280);

  await db
    .insert(mailMessages)
    .values({
      mailboxId: mailbox.id,
      folder: "inbox",
      direction: "inbound",
      messageId: msgId,
      fromAddress: input.fromAddress.trim().toLowerCase().slice(0, 254),
      fromName: input.fromName?.trim()?.slice(0, 128) || null,
      toAddresses: [mailbox.address],
      ccAddresses: (input.ccAddresses ?? []).map((a) => a.trim().toLowerCase()),
      subject,
      snippet,
      textBody,
      htmlBody,
      isRead: false,
      deliveryStatus: "received",
      messageDate: new Date(),
    })
    .onConflictDoNothing();

  return { delivered: true, mailboxId: mailbox.id };
}
