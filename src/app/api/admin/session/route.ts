import { getAdminIdentity } from "../../../lib/admin";
import { DomainError } from "../../../../globals/errors";
import { authError, authJson } from "../auth-http";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const identity = await getAdminIdentity();
    if (!identity) throw new DomainError("UNAUTHENTICATED");
    return authJson({ data: identity });
  } catch (error) {
    return authError(error);
  }
}
