import { revalidatePath } from "next/cache";
import { getAdminIdentity, requireAdminPermission } from "../../app/lib/admin";
import { loadEnv } from "../../globals/config";
import { DomainError, isDomainError } from "../../globals/errors";
import { createAdminAccount, updateAdminAccount } from "./accounts";
import type { AdminAction } from "./access";
import {
  consoleResource, consoleId, consoleBody, listOptions, validated, emptyActionSchema, returnActionSchema,
} from "./console-validation";
import {
  listConsoleRecords, getConsoleRecord, createConsoleVariety, updateConsoleRecord, fulfillConsoleOrder,
  verifyConsolePayment, resolveConsoleReturn, consoleDashboard,
} from "./console-data";

const responseHeaders = { "Cache-Control": "no-store", "Vary": "Cookie" };

export function consoleResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: responseHeaders });
}

/** Expected domain failures expose only translated messages, never SQL/detail. */
export function consoleError(error: unknown): Response {
  if (isDomainError(error)) return consoleResponse({ error: { code: error.code, message: error.messageFa } }, error.status);
  return consoleResponse({ error: { code: "INTERNAL", message: "خطای غیرمنتظره‌ای رخ داد." } }, 500);
}

export async function handleConsoleList(request: Request, rawResource: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    await requireAdminPermission(resource, "list");
    const result = await listConsoleRecords(resource, listOptions(new URL(request.url), resource));
    return consoleResponse(result);
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleShow(_request: Request, rawResource: string, rawId: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    await requireAdminPermission(resource, "show");
    return consoleResponse({ data: await getConsoleRecord(resource, consoleId(rawId)) });
  } catch (error) { return consoleError(error); }
}

function refreshContent(): void {
  revalidatePath("/", "layout");
}

export async function handleConsoleCreate(request: Request, rawResource: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "create");
    const input = await consoleBody(request, loadEnv().SITE_URL);
    if (resource === "varieties") {
      const data = await createConsoleVariety(input, actor);
      refreshContent();
      return consoleResponse({ data }, 201);
    }
    if (resource === "users") {
      // Account module validates the allowlisted payload and audits its own write.
      const data = await createAdminAccount(input as Parameters<typeof createAdminAccount>[0], actor);
      return consoleResponse({ data }, 201);
    }
    throw new DomainError("FORBIDDEN");
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleUpdate(request: Request, rawResource: string, rawId: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    const actor = await requireAdminPermission(resource, "edit");
    const id = consoleId(rawId);
    const input = await consoleBody(request, loadEnv().SITE_URL);
    if (resource === "users") {
      const data = await updateAdminAccount(id, input as Parameters<typeof updateAdminAccount>[1], actor);
      return consoleResponse({ data });
    }
    const data = await updateConsoleRecord(resource, id, input, actor);
    refreshContent();
    return consoleResponse({ data });
  } catch (error) { return consoleError(error); }
}

export async function handleConsoleAction(request: Request, rawResource: string, rawId: string, rawAction: string): Promise<Response> {
  try {
    const resource = consoleResource(rawResource);
    // Match both resource and action: full admins still cannot rewrite status.
    if (!((resource === "orders" && rawAction === "fulfill") || (resource === "payments" && rawAction === "verify") || (resource === "returns" && (rawAction === "approve" || rawAction === "reject")))) {
      throw new DomainError("NOT_FOUND");
    }
    const actor = await requireAdminPermission(resource, rawAction as AdminAction);
    const id = consoleId(rawId);
    const input = await consoleBody(request, loadEnv().SITE_URL);
    let data: Record<string, unknown>;
    if (resource === "orders") {
      validated(emptyActionSchema, input);
      data = await fulfillConsoleOrder(id, actor);
    } else if (resource === "payments") {
      validated(emptyActionSchema, input);
      data = await verifyConsolePayment(id, actor);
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
