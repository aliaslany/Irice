import { readImageUpload, removeUnattachedImage, saveAdminImage } from "../../../../modules/admin/images";
import { getCurrentCustomer } from "../../../lib/session";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  let filename: string | undefined;
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      return Response.json({ ok: false, error: "برای آپلود فیش ابتدا وارد شوید." }, { status: 401 });
    }
    const bytes = await readImageUpload(request);
    filename = await saveAdminImage(bytes);
    return Response.json({ ok: true, fileUrl: `/media/images/${filename}` }, { status: 201 });
  } catch (error) {
    if (filename) await removeUnattachedImage(filename).catch(() => undefined);
    const msg = error instanceof Error ? error.message : "خطا در آپلود تصویر فیش";
    return Response.json({ ok: false, error: msg }, { status: 400 });
  }
}
