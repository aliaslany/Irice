import { loadEnv } from "../../../globals/config";
import { DomainError } from "../../../globals/errors";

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
  if (!request.body) throw new DomainError("VALIDATION");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) {
        await reader.cancel();
        throw new DomainError("VALIDATION");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try {
    const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("object required");
    return body as Record<string, unknown>;
  } catch {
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
