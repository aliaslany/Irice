import { handleConsoleDelete, handleConsoleShow, handleConsoleUpdate } from "../../../../../modules/admin/console-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ resource: string; id: string }> };

export async function GET(request: Request, context: Context): Promise<Response> {
  const { resource, id } = await context.params;
  return handleConsoleShow(request, resource, id);
}
export async function PATCH(request: Request, context: Context): Promise<Response> {
  const { resource, id } = await context.params;
  return handleConsoleUpdate(request, resource, id);
}
export async function DELETE(request: Request, context: Context): Promise<Response> {
  const { resource, id } = await context.params;
  return handleConsoleDelete(request, resource, id);
}
