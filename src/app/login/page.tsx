import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loadEnv } from "../../globals/config";
import { getCurrentCustomer } from "../lib/session";
import { OtpLogin } from "../checkout/OtpLogin";

export const metadata: Metadata = {
  title: "ورود به حساب کاربری",
  description: "ورود به پروفایل کاربری با شماره موبایل در فروشگاه برنج از دست",
  robots: { index: false },
};

interface LoginPageProps {
  searchParams: Promise<{ redirect?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const customer = await getCurrentCustomer();
  const { redirect: redirectTarget = "/account" } = await searchParams;

  // If already logged in, redirect directly to account or target
  if (customer) {
    redirect(redirectTarget);
  }

  const isDev = loadEnv().ALLOW_DEV_OTP_PEEK;

  return (
    <div className="mx-auto max-w-md py-6 sm:py-10">
      <div className="mb-6 text-center">
        <span className="inline-block rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
          ورود سریع و امن با پیامک
        </span>
        <h1 className="mt-3 text-2xl font-bold text-ink">ورود به حساب کاربری</h1>
        <p className="mt-2 text-sm text-muted">
          برای مشاهده سابقه خرید، تمبرهای ارقام برنج، امتیازها و نشان‌های وفاداری وارد شوید.
        </p>
      </div>

      <div className="shadow-[var(--shadow-card)]">
        <OtpLogin isDev={isDev} redirectTo={redirectTarget} />
      </div>

      <div className="mt-8 rounded-2xl border border-line/70 bg-surface-sunken/60 p-5 text-xs text-muted shadow-xs">
        <p className="font-bold text-ink">بدون نیاز به ثبت‌نام قبلی یا گذرواژه</p>
        <p className="mt-1.5 leading-relaxed">
          تنها با وارد کردن شماره موبایل خود و کد تایید ۵ رقمی پیامک‌شده، بلافاصله به پروفایل شخصی، سوابق سفارش و شناسنامه خریدهای خود دسترسی پیدا می‌کنید.
        </p>
      </div>
    </div>
  );
}
