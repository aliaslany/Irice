import { serveAdminMedia } from "../../../../modules/admin/media";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ filename: string }> }): Promise<Response> {
  return serveAdminMedia(request, (await params).filename);
}

export async function HEAD(request: Request, { params }: { params: Promise<{ filename: string }> }): Promise<Response> {
  return serveAdminMedia(request, (await params).filename);
}
