import { handleConsoleDashboard } from "../../../../modules/admin/console-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return handleConsoleDashboard();
}
