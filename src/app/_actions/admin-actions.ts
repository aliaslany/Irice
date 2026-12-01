"use server";

/** Server Actions remain HTTP endpoints: validate origin, permission and input on every write. */
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadEnv } from "../../globals/config";
import { DomainError } from "../../globals/errors";
import { extractClientIp } from "../../globals/http";
import { loginAdminAccount, loginAdminToken } from "../../modules/admin/accounts";
import { resolveConsoleReturn } from "../../modules/admin/console-data";
import { consoleId, returnActionSchema, validated } from "../../modules/admin/console-validation";
import { attachCertificateToLot, markOrderFulfilled } from "../../modules/admin/operations";
import { CertificateUploadError, saveCertificateFile } from "../../modules/certificates/storage";
import { clearAdminCookie, requireAdminPermission, setAdminCookie } from "../lib/admin";
import type { ActionResult } from "./identity-actions";

async function requireActionOrigin(): Promise<void> {
  if ((await headers()).get("origin") !== new URL(loadEnv().SITE_URL).origin) throw new DomainError("FORBIDDEN");
}

function formText(formData: FormData, field: string, maxLength: number): string {
  const value = formData.get(field);
  if (value === null) return "";
  if (typeof value !== "string" || value.length > maxLength) throw new DomainError("VALIDATION");
  return value;
}

export async function adminLoginAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireActionOrigin();
    const email = formText(formData, "email", 254).trim();
    const password = formText(formData, "password", 256);
    const token = formText(formData, "token", 4096);
    if ((email && token) || (!email && password)) throw new DomainError("VALIDATION");
    if (email) {
      const sourceKey = extractClientIp(await headers());
      const account = await loginAdminAccount(email, password, sourceKey ? { sourceKey } : undefined);
      await setAdminCookie(account);
    } else {
      await loginAdminToken(token);
      await setAdminCookie();
    }
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.code === "UNAUTHENTICATED" ? "اطلاعات ورود معتبر نیست." : error.messageFa };
    throw error;
  }
  redirect("/admin/console");
}

export async function adminLogoutAction(): Promise<void> {
  await requireActionOrigin();
  await clearAdminCookie();
  redirect("/admin/login");
}

export async function approveReturnAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireActionOrigin();
    const actor = await requireAdminPermission("returns", "approve");
    const returnRequestId = consoleId(formText(formData, "returnRequestId", 36));
    const { resolutionNote } = validated(returnActionSchema, { resolutionNote: formText(formData, "resolutionNote", 2000) });
    await resolveConsoleReturn(returnRequestId, "approve", resolutionNote || undefined, actor);
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    throw error;
  }
  revalidatePath("/admin/returns");
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function rejectReturnAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireActionOrigin();
    const actor = await requireAdminPermission("returns", "reject");
    const returnRequestId = consoleId(formText(formData, "returnRequestId", 36));
    const { resolutionNote } = validated(returnActionSchema, { resolutionNote: formText(formData, "resolutionNote", 2000) });
    await resolveConsoleReturn(returnRequestId, "reject", resolutionNote, actor);
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    throw error;
  }
  revalidatePath("/admin/returns");
  return { ok: true };
}

export async function markFulfilledAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireActionOrigin();
    const actor = await requireAdminPermission("orders", "fulfill");
    const orderId = consoleId(formText(formData, "orderId", 36));
    await markOrderFulfilled(orderId, actor);
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    throw error;
  }
  revalidatePath("/admin/orders");
  return { ok: true };
}

const CERTIFICATE_KINDS = ["lab_analysis", "origin", "organic", "health"] as const;

export async function attachCertificateAction(formData: FormData): Promise<ActionResult> {
  try {
    await requireActionOrigin();
    const actor = await requireAdminPermission("certificates", "create");
    const lotCode = formText(formData, "lotCode", 32).trim();
    const kindRaw = formText(formData, "kind", 32);
    const issuer = formText(formData, "issuer", 128).trim();
    const referenceNo = formText(formData, "referenceNo", 64).trim();
    const issuedAtRaw = formText(formData, "issuedAt", 10);
    const file = formData.get("file");
    if (!lotCode || !issuer || !issuedAtRaw) return { ok: false, error: "همه فیلدهای الزامی را پر کنید." };
    if (!CERTIFICATE_KINDS.includes(kindRaw as (typeof CERTIFICATE_KINDS)[number])) return { ok: false, error: "نوع گواهی نامعتبر است." };
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "فایل گواهی را انتخاب کنید." };
    if (file.size > 10 * 1024 * 1024) return { ok: false, error: "حجم فایل نباید بیشتر از ۱۰ مگابایت باشد." };
    const issuedAt = new Date(issuedAtRaw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issuedAtRaw) || Number.isNaN(issuedAt.getTime()) || issuedAt.toISOString().slice(0, 10) !== issuedAtRaw) return { ok: false, error: "تاریخ صدور نامعتبر است." };
    const bytes = new Uint8Array(await file.arrayBuffer());
    let fileUrl: string;
    try {
      fileUrl = await saveCertificateFile(bytes, file.name);
    } catch (error) {
      if (error instanceof CertificateUploadError) return { ok: false, error: error.message };
      throw error;
    }

    await attachCertificateToLot({
      lotCode,
      kind: kindRaw as (typeof CERTIFICATE_KINDS)[number],
      issuer,
      ...(referenceNo ? { referenceNo } : {}),
      issuedAt,
      fileUrl,
    }, actor);
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    throw error;
  }
  revalidatePath("/admin/certificates");
  revalidatePath("/", "layout");
  return { ok: true };
}
