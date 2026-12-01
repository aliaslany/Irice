"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addresses, carts } from "../../db/schema/index";
import { db } from "../../db/client";
import { DomainError } from "../../globals/errors";
import { attachCustomerToCart } from "../../modules/cart/queries";
import { requestOtp, verifyOtp } from "../../modules/identity/queries";
import { defaultSmsSender } from "../../modules/identity/sms";
import { CART_COOKIE, clearSessionCookie, getCurrentCustomer, setSessionCookie } from "../lib/session";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

export async function requestOtpAction(mobile: string): Promise<ActionResult> {
  try {
    await requestOtp(mobile, defaultSmsSender());
    return { ok: true };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    console.error("requestOtpAction error:", error);
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("426") || msg.includes("سرویس پیشرفته")) {
      return { ok: false, error: "سامانه پیامک موقتاً در حال به‌روزرسانی است. لطفاً دقایقی دیگر تلاش کنید یا با پشتیبانی تماس بگیرید." };
    }
    if (msg.includes("411") || msg.includes("اعتبار")) {
      return { ok: false, error: "سامانه پیامک در حال شارژ اعتبار است. لطفاً با پشتیبانی تماس بگیرید." };
    }
    return { ok: false, error: "ارسال کد پیامکی با خطا مواجه شد. لطفاً دوباره تلاش کنید." };
  }
}

/** Verify the code, log the customer in, and fold their guest cart into their account. */
export async function verifyOtpAction(mobile: string, code: string): Promise<ActionResult> {
  try {
    const customer = await verifyOtp(mobile, code);
    await setSessionCookie(customer.id);

    const store = await cookies();
    const cartToken = store.get(CART_COOKIE)?.value;
    if (cartToken) {
      const [cart] = await db.select().from(carts).where(eq(carts.cartToken, cartToken));
      if (cart) await attachCustomerToCart(cart.id, customer.id);
    }

    revalidatePath("/checkout");
    revalidatePath("/account");
    return { ok: true };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    console.error("verifyOtpAction error:", error);
    return { ok: false, error: "کد تأیید نادرست یا منقضی شده است. لطفاً دوباره تلاش کنید." };
  }
}

export async function logoutAction(): Promise<void> {
  await clearSessionCookie();
  redirect("/");
}

export async function addAddressAction(formData: FormData): Promise<ActionResult> {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) return { ok: false, error: "برای افزودن آدرس ابتدا وارد شوید." };

    const recipientName = String(formData.get("recipientName") ?? "").trim();
    const recipientMobile = String(formData.get("recipientMobile") ?? "").trim();
    const province = String(formData.get("province") ?? "").trim();
    const city = String(formData.get("city") ?? "").trim();
    const line1 = String(formData.get("line1") ?? "").trim();
    const postalCode = String(formData.get("postalCode") ?? "").trim() || null;

    if (!recipientName || !recipientMobile || !province || !city || !line1) {
      return { ok: false, error: "همه فیلدهای الزامی را پر کنید." };
    }

    await db.insert(addresses).values({
      customerId: customer.id,
      recipientName,
      recipientMobile,
      province,
      city,
      line1,
      postalCode,
    });
    revalidatePath("/checkout");
    return { ok: true };
  } catch (error) {
    if (error instanceof DomainError) return { ok: false, error: error.messageFa };
    console.error("addAddressAction error:", error);
    return { ok: false, error: "ثبت نشانی با خطا مواجه شد. لطفاً دوباره تلاش کنید." };
  }
}

export interface UpdateProfileInput {
  displayName?: string | null;
  email?: string | null;
  nationalCode?: string | null;
  bio?: string | null;
}

export async function updateCustomerProfileAction(input: UpdateProfileInput): Promise<ActionResult> {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) return { ok: false, error: "برای ویرایش مشخصات ابتدا وارد شوید." };

    const { customers } = await import("../../db/schema/identity");
    const { toLatinDigits } = await import("../../globals/digits");

    const displayName = input.displayName?.trim() || null;
    const rawEmail = input.email?.trim() || null;
    const rawNationalCode = input.nationalCode ? toLatinDigits(input.nationalCode).replace(/\D/g, "") : null;
    const bio = input.bio?.trim() || null;

    if (displayName && displayName.length > 128) {
      return { ok: false, error: "نام و نام خانوادگی نباید بیشتر از ۱۲۸ کاراکتر باشد." };
    }

    if (rawEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(rawEmail) || rawEmail.length > 255) {
        return { ok: false, error: "فرمت ایمیل واردشده نامعتبر است." };
      }
    }

    if (rawNationalCode && rawNationalCode.length > 0) {
      if (rawNationalCode.length !== 10) {
        return { ok: false, error: "کد ملی باید دقیقاً ۱۰ رقم باشد." };
      }
    }

    if (bio && bio.length > 2000) {
      return { ok: false, error: "توضیحات بیشتر از حد مجاز است." };
    }

    await db
      .update(customers)
      .set({
        displayName,
        email: rawEmail,
        nationalCode: rawNationalCode || null,
        bio,
        updatedAt: new Date(),
      })
      .where(eq(customers.id, customer.id));

    revalidatePath("/account");
    return { ok: true };
  } catch (error) {
    console.error("updateCustomerProfileAction error:", error);
    return { ok: false, error: "ذخیره تغییرات با خطا مواجه شد. لطفاً دوباره تلاش کنید." };
  }
}
