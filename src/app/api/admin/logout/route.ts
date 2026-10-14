import { clearAdminCookie } from "../../../lib/admin";
import { authError, authJson, requireSameOrigin } from "../auth-http";

export async function POST(request: Request): Promise<Response> {
  try {
    requireSameOrigin(request);
    await clearAdminCookie();
    return authJson({ data: { loggedOut: true } });
  } catch (error) {
    return authError(error);
  }
}
