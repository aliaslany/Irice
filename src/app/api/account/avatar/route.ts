import { getCurrentCustomer } from "../../../lib/session";
import { readImageUpload, removeUnattachedImage, saveAdminImage } from "../../../../modules/admin/images";
import { db } from "../../../../db/client";
import { customers } from "../../../../db/schema/identity";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return Response.json({ ok: false, error: "برای تغییر تصویر نمایه ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  let filename: string | undefined;
  try {
    const bytes = await readImageUpload(request);
    filename = await saveAdminImage(bytes);
    const avatarUrl = `/media/images/${filename}`;

    await db
      .update(customers)
      .set({ avatarUrl, updatedAt: new Date() })
      .where(eq(customers.id, customer.id));

    return Response.json({ ok: true, avatarUrl }, { status: 200 });
  } catch (error) {
    if (filename) await removeUnattachedImage(filename).catch(() => undefined);
    const message = error instanceof Error ? error.message : "آپلود تصویر نمایه با خطا مواجه شد.";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}

export async function DELETE(): Promise<Response> {
  const customer = await getCurrentCustomer();
  if (!customer) {
    return Response.json({ ok: false, error: "ابتدا وارد حساب خود شوید." }, { status: 401 });
  }

  await db
    .update(customers)
    .set({ avatarUrl: null, updatedAt: new Date() })
    .where(eq(customers.id, customer.id));

  return Response.json({ ok: true, avatarUrl: null }, { status: 200 });
}
