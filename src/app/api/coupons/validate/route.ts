import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../../../../db/client";
import { coupons } from "../../../../db/schema/index";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const code = String(body.code ?? "").trim().toUpperCase();
    const subtotalRial = Number(body.subtotalRial ?? 0);

    if (!code) {
      return NextResponse.json({ ok: false, message: "لطفاً کد تخفیف را وارد کنید." }, { status: 400 });
    }

    const [coupon] = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.code, code), eq(coupons.isActive, true), isNull(coupons.deletedAt)))
      .limit(1);

    if (!coupon) {
      return NextResponse.json({ ok: false, message: "کد تخفیف واردشده معتبر یا فعال نیست." }, { status: 400 });
    }

    const now = new Date();
    if (coupon.expiresAt && coupon.expiresAt < now) {
      return NextResponse.json({ ok: false, message: "مهلت استفاده از این کد تخفیف به پایان رسیده است." }, { status: 400 });
    }

    if (coupon.usageLimit !== null && coupon.usageLimit !== undefined && coupon.usageCount >= coupon.usageLimit) {
      return NextResponse.json({ ok: false, message: "سقف مجاز استفاده از این کد تخفیف تکمیل شده است." }, { status: 400 });
    }

    const minOrderRial = coupon.minOrderToman * 10;
    if (subtotalRial > 0 && subtotalRial < minOrderRial) {
      const minTomanFormatted = new Intl.NumberFormat("fa-IR").format(coupon.minOrderToman);
      return NextResponse.json({
        ok: false,
        message: `حداقل مبلغ سفارش برای استفاده از این کد تخفیف ${minTomanFormatted} تومان است.`,
      }, { status: 400 });
    }

    let discountRial = 0;
    if (coupon.discountType === "percentage") {
      discountRial = Math.floor(subtotalRial * (coupon.discountValue / 100));
      if (coupon.maxDiscountToman) {
        const maxRial = coupon.maxDiscountToman * 10;
        discountRial = Math.min(discountRial, maxRial);
      }
    } else {
      discountRial = Math.min(coupon.discountValue * 10, subtotalRial);
    }

    return NextResponse.json({
      ok: true,
      couponId: coupon.id,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountRial,
      message: coupon.discountType === "percentage"
        ? `کد تخفیف ${coupon.discountValue}٪ با موفقیت اعمال شد.`
        : `کد تخفیف ${new Intl.NumberFormat("fa-IR").format(coupon.discountValue)} تومانی با موفقیت اعمال شد.`,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, message: "خطایی در بررسی کد تخفیف رخ داد." }, { status: 500 });
  }
}
