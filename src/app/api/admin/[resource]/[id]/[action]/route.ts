import { handleConsoleAction } from "../../../../../../modules/admin/console-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string; id: string; action: string }> };

export async function POST(request: Request, context: Context): Promise<Response> {
  const { resource, id, action } = await context.params;
  return handleConsoleAction(request, resource, id, action);
}
