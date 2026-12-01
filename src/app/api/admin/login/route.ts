import { loginAdminAccount, loginAdminToken } from "../../../../modules/admin/accounts";
import { setAdminCookie } from "../../../lib/admin";
import { DomainError } from "../../../../globals/errors";
import { extractClientIp } from "../../../../globals/http";
import { authError, authJson, readLoginBody, requireSameOrigin } from "../auth-http";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  try {
    requireSameOrigin(request);
    const body = await readLoginBody(request);
    if (typeof body.token === "string" && body.email === undefined && body.password === undefined) {
      if (body.token.length > 4096) throw new DomainError("VALIDATION");
      const identity = await loginAdminToken(body.token);
      await setAdminCookie();
      return authJson({ data: identity });
    }
    if (typeof body.email !== "string" || typeof body.password !== "string" || body.token !== undefined) {
      throw new DomainError("VALIDATION");
    }
    if (body.email.length > 254 || body.password.length > 256) throw new DomainError("VALIDATION");
    const sourceKey = extractClientIp(request.headers);
    const account = await loginAdminAccount(body.email, body.password, sourceKey ? { sourceKey } : undefined);
    await setAdminCookie(account);
    return authJson({ data: { id: account.id, name: account.name, role: account.role } });
  } catch (error) {
    return authError(error);
  }
}
