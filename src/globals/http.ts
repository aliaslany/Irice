import { isIP } from "node:net";

export class PayloadTooLargeError extends Error {
  constructor(public readonly maxBytes: number) {
    super(`Request body exceeded ${maxBytes} bytes`);
    this.name = "PayloadTooLargeError";
  }
}

export class InvalidJsonBodyError extends Error {
  constructor(message = "Invalid JSON request body") {
    super(message);
    this.name = "InvalidJsonBodyError";
  }
}

/**
 * Extract the proxy-validated client IP from `X-Forwarded-For`.
 *
 * Caddy (`reverse_proxy 127.0.0.1:3000`) strips untrusted incoming `X-Forwarded-*`
 * headers and sets `X-Forwarded-For` from the TCP peer address, while passing
 * client-supplied headers such as `X-Real-IP` and `CF-Connecting-IP` untouched.
 * Ignoring non-`X-Forwarded-*` headers and reading the rightmost valid hop
 * prevents callers from spoofing headers to evade throttling or inflate DB rows.
 */
export function extractClientIp(headers: Pick<Headers, "get">): string | undefined {
  const forwarded = headers.get("x-forwarded-for");
  if (!forwarded) return undefined;
  const parts = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const candidate = parts[i]!.toLowerCase();
    if (isIP(candidate) !== 0) {
      return candidate.startsWith("::ffff:") && isIP(candidate.slice(7)) === 4
        ? candidate.slice(7)
        : candidate;
    }
  }
  return undefined;
}

/**
 * Stream a JSON request body up to `maxBytes` before decoding/parsing so oversized
 * payloads are cancelled immediately instead of buffering unbounded memory.
 */
export async function readJsonWithLimit(request: Request, maxBytes: number): Promise<unknown> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader !== null && contentLengthHeader.trim() !== "") {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > maxBytes) {
      throw new PayloadTooLargeError(maxBytes);
    }
  }
  if (!request.body) {
    throw new InvalidJsonBodyError("Missing request body");
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new PayloadTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new InvalidJsonBodyError("Empty request body");
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new InvalidJsonBodyError();
  }
}
