import { handleConsoleCreate, handleConsoleList } from "../../../../modules/admin/console-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  return handleConsoleList(request, (await context.params).resource);
}
export async function POST(request: Request, context: Context): Promise<Response> {
  return handleConsoleCreate(request, (await context.params).resource);
}
