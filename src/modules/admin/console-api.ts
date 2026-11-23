import { revalidatePath } from "next/cache";
import { getAdminIdentity, requireAdminPermission } from "../../app/lib/admin";
import { loadEnv } from "../../globals/config";
import { DomainError, isDomainError } from "../../globals/errors";
import { createAdminAccount, updateAdminAccount } from "./accounts";
import type { AdminAction } from "./access";
import {
  consoleResource, consoleId, consoleBody, listOptions, validated, emptyActionSchema, returnActionSchema,
  fulfillOrderActionSchema, resendSmsActionSchema, paymentVerificationActionSchema, testTelegramActionSchema,
  ValidationErrorWithIssues, formatZodErrorsForReactAdmin,
} from "./console-validation";
import {
  listConsoleRecords, getConsoleRecord, createConsoleBankAccount, createConsoleVariety, createConsoleLot, createConsoleSku,
  createConsoleOrder, createConsolePayment, createConsoleCustomer, createConsoleReview, createConsoleReturn,
  createConsoleHomeGallery, createConsolePackagingOption, createConsoleProductBadge, createConsoleCoupon, createConsolePickupLocation,
  createConsoleGuide, createConsoleShippingMethod, createConsoleShippingZone,
  updateConsoleRecord, deleteConsoleRecord, fulfillConsoleOrder, deliverConsoleOrder, cancelConsoleOrder, syncConsoleLotPackaging,
  resendConsoleOrderSms, verifyConsolePayment, resolveConsoleReturn, consoleDashboard,
} from "./console-data";

const responseHeaders = { "Cache-Control": "no-store", "Vary": "Cookie" };

export function consoleResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: responseHeaders });
}

/** Expected domain failures expose only translated messages, never SQL/detail. */
export function consoleError(error: unknown): Response {
  // eslint-disable-next-line no-console
  console.error("ADMIN_CONSOLE_ERROR:", error);
  if (error instanceof ValidationErrorWithIssues) {
    const formatted = formatZodErrorsForReactAdmin(error.issues);
    return consoleResponse(
      {
        error: { code: "VALIDATION", message: formatted.message, errors: formatted.errors },
        message: formatted.message,
        errors: formatted.errors,
      },
      422,
    );
  }
  if (isDomainError(error)) return consoleResponse({ error: { code: error.code, message: error.messageFa } }, error.status);
  return consoleResponse({ error: { code: "INTERNAL", message: "خطای غیرمنتظره‌ای رخ داد." } }, 500);
}

export async function handleConsoleList(request: Request, rawResource: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "list");
    const result = await listConsoleRecords(resource, listOptions(new URL(request.url), resource), actor);
    return consoleResponse(result);
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleShow(_request: Request, rawResource: string, rawId: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "show");
    return consoleResponse({ data: await getConsoleRecord(resource, consoleId(rawId), actor) });
  } catch (error) { return consoleError(error); }
}

function refreshContent(): void {
  revalidatePath("/", "layout");
}

function sanitizePayload(raw: unknown): unknown {
  if (typeof raw === "object" && raw !== null && !Array.isArray(raw)) {
    const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, ...rest } = raw as Record<string, unknown>;
    return rest;
  }
  return raw;
}

export async function handleConsoleCreate(request: Request, rawResource: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "create");
    const rawInput = await consoleBody(request, loadEnv().SITE_URL);
    const input = sanitizePayload(rawInput);
    let data: unknown;
    switch (resource) {
      case "bank_accounts":
        data = await createConsoleBankAccount(input, actor);
        break;
      case "varieties":
        data = await createConsoleVariety(input, actor);
        break;
      case "lots":
        data = await createConsoleLot(input, actor);
        break;
      case "skus":
        data = await createConsoleSku(input, actor);
        break;
      case "orders":
        data = await createConsoleOrder(input, actor);
        break;
      case "payments":
        data = await createConsolePayment(input, actor);
        break;
      case "customers":
        data = await createConsoleCustomer(input, actor);
        break;
      case "reviews":
        data = await createConsoleReview(input, actor);
        break;
      case "returns":
        data = await createConsoleReturn(input, actor);
        break;
      case "users":
        data = await createAdminAccount(input as Parameters<typeof createAdminAccount>[0], actor);
        break;
      case "home_gallery":
        data = await createConsoleHomeGallery(input, actor);
        break;
      case "packaging_options":
        data = await createConsolePackagingOption(input, actor);
        break;
      case "product_badges":
        data = await createConsoleProductBadge(input, actor);
        break;
      case "coupons":
        data = await createConsoleCoupon(input, actor);
        break;
      case "pickup_locations":
        data = await createConsolePickupLocation(input, actor);
        break;
      case "guides":
        data = await createConsoleGuide(input, actor);
        break;
      case "shipping_methods":
        data = await createConsoleShippingMethod(input, actor);
        break;
      case "shipping_zones":
        data = await createConsoleShippingZone(input, actor);
        break;
      default:
        throw new DomainError("FORBIDDEN");
    }
    refreshContent();
    return consoleResponse({ data }, 201);
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleUpdate(request: Request, rawResource: string, rawId: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "edit");
    const id = consoleId(rawId);
    const rawInput = await consoleBody(request, loadEnv().SITE_URL);
    const input = sanitizePayload(rawInput);
    if (resource === "users") {
      const data = await updateAdminAccount(id, input as Parameters<typeof updateAdminAccount>[1], actor);
      return consoleResponse({ data });
    }
    const data = await updateConsoleRecord(resource, id, input, actor);
    refreshContent();
    return consoleResponse({ data });
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleDelete(_request: Request, rawResource: string, rawId: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "delete");
    const id = consoleId(rawId);
    const data = await deleteConsoleRecord(resource, id, actor);
    refreshContent();
    return consoleResponse({ data });
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleAction(request: Request, rawResource: string, rawId: string, rawAction: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    // Match both resource and action: full admins still cannot rewrite status.
    const isAllowedOrderAction = resource === "orders" && ["fulfill", "delivered", "cancel", "resend_sms"].includes(rawAction);
    const isAllowedLotAction = resource === "lots" && rawAction === "sync_packaging";
    const isAllowedPaymentAction = resource === "payments" && rawAction === "verify";
    const isAllowedReturnAction = resource === "returns" && (rawAction === "approve" || rawAction === "reject");
    const isAllowedSettingsAction = resource === "settings" && rawAction === "test_telegram";

    if (!isAllowedOrderAction && !isAllowedLotAction && !isAllowedPaymentAction && !isAllowedReturnAction && !isAllowedSettingsAction) {
      throw new DomainError("NOT_FOUND");
    }

    const actionPermission: AdminAction = rawAction === "resend_sms" ? "show"
      : rawAction === "cancel" || rawAction === "sync_packaging" || rawAction === "test_telegram" ? "edit"
      : rawAction === "delivered" ? "fulfill" : (rawAction as AdminAction);
    const actor = await requireAdminPermission(resource, actionPermission);
    const id = consoleId(rawId);
    const input = await consoleBody(request, loadEnv().SITE_URL);
    let data: Record<string, unknown>;

    if (resource === "orders") {
      if (rawAction === "fulfill") {
        const shippingDetails = validated(fulfillOrderActionSchema, input);
        data = Object.keys(shippingDetails).length > 0
          ? await fulfillConsoleOrder(id, actor, shippingDetails)
          : await fulfillConsoleOrder(id, actor);
      } else if (rawAction === "delivered" || rawAction === "cancel") {
        validated(emptyActionSchema, input);
        data = rawAction === "delivered" ? await deliverConsoleOrder(id, actor) : await cancelConsoleOrder(id, actor);
      } else {
        const { stage, reason } = validated(resendSmsActionSchema, input);
        data = await resendConsoleOrderSms(id, actor, stage, reason);
      }
    } else if (resource === "lots") {
      validated(emptyActionSchema, input);
      data = await syncConsoleLotPackaging(id, actor);
    } else if (resource === "payments") {
      const verification = validated(paymentVerificationActionSchema, input);
      data = Object.keys(verification).length > 0
        ? await verifyConsolePayment(id, actor, verification)
        : await verifyConsolePayment(id, actor);
    } else if (resource === "settings") {
      const actionPayload = validated(testTelegramActionSchema, input);
      const { sendTelegramMessage } = await import("../notifications/telegram");
      const testMsg = "🌾 *تست اتصال به تلگرام از دست*\n\n" +
        "✅ اتصال ربات تلگرام با پنل مدیریت با موفقیت برقرار شد!\n" +
        "اعلان‌های سفارشات جدید و پرداخت‌ها به این شناسه ارسال خواهند شد.\n\n" +
        "⏰ زمان: " + new Date().toLocaleString("fa-IR");
      const result = await sendTelegramMessage(testMsg, {
        botToken: actionPayload.botToken,
        chatId: actionPayload.chatId,
        telegramApiUrl: actionPayload.telegramApiUrl,
      });
      if (!result.success) {
        throw new DomainError("VALIDATION", result.error || "خطا در ارسال پیام به تلگرام", {}, result.error);
      }
      data = { success: true, message: "پیام تستی با موفقیت به تلگرام ارسال شد." };
    } else {
      const { resolutionNote } = validated(returnActionSchema, input);
      if (rawAction === "reject" && !resolutionNote) throw new DomainError("VALIDATION");
      data = await resolveConsoleReturn(id, rawAction as "approve" | "reject", resolutionNote, actor);
    }
    refreshContent();
    return consoleResponse({ data });
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleDashboard(): Promise<Response> {
  try {
    const actor = await getAdminIdentity();
    if (!actor) throw new DomainError("UNAUTHENTICATED");
    return consoleResponse({ data: await consoleDashboard(actor) });
  } catch (error) { return consoleError(error); }
}
