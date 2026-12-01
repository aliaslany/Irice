import { loadEnv } from "../../../globals/config";
import { DomainError } from "../../../globals/errors";
import { readJsonWithLimit } from "../../../globals/http";

export function requireSameOrigin(request: Request): void {
  const expected = new URL(loadEnv().SITE_URL).origin;
  if (request.headers.get("origin") !== expected) {
    throw new DomainError("FORBIDDEN");
  }
}

/** Bound the body before parsing; never log credentials or the rejected body. */
export async function readLoginBody(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    throw new DomainError("VALIDATION");
  }
  try {
    const body = await readJsonWithLimit(request, 8192);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new DomainError("VALIDATION");
    return body as Record<string, unknown>;
  } catch (error) {
    if (error instanceof DomainError) throw error;
    throw new DomainError("VALIDATION");
  }
}

export function authJson(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", Vary: "Cookie" },
  });
}

export function authError(error: unknown): Response {
  if (error instanceof DomainError) {
    return authJson({ error: { message: error.messageFa, code: error.code } }, error.status);
  }
  return authJson({ error: { message: "خطای غیرمنتظره‌ای رخ داد.", code: "INTERNAL" } }, 500);
}
