import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_GRAPH_BASE, SITE_NAME_FA } from "../../modules/seo/structured-data";
import { getSupportContacts } from "../../modules/support/contacts";

const description = "راهنمای پیگیری سفارش، پرداخت، ورود به حساب و درخواست مرجوعی در از دست؛ پاسخ پرسش‌های متداول و راه‌های ارتباطی.";

export const metadata: Metadata = {
  title: "پشتیبانی و ارتباط با ما",
  description,
  alternates: { canonical: "/support" },
  openGraph: {
    ...OPEN_GRAPH_BASE,
    title: `پشتیبانی و ارتباط با ما | ${SITE_NAME_FA}`,
    description,
    url: "/support",
  },
};

const helpChoices = [
  {
    title: "پیگیری سفارش",
    description: "در حساب خود، سفارش موردنظر را باز کنید و وضعیت پرداخت، ارسال و جزئیات آن را ببینید.",
    href: "/account",
    action: "مشاهده سفارش‌های من",
  },
  {
    title: "درخواست مرجوعی",
    description: "در جزئیات سفارش، اگر سفارش شرایط بازگشت را داشته باشد، می‌توانید درخواست مرجوعی ثبت کنید.",
    href: "/account",
    action: "رفتن به جزئیات سفارش",
  },
  {
    title: "سفارش و پرداخت",
    description: "مراحل خرید، محاسبه هزینه ارسال و کارهایی را که پس از پرداخت ناموفق باید انجام دهید بخوانید.",
    href: "/guides/ordering-and-payment",
    action: "راهنمای خرید و پرداخت",
  },
  {
    title: "ورود به حساب",
    description: "درباره ورود با شماره موبایل، دریافت کد تأیید و دسترسی دوباره به حساب راهنمایی بگیرید.",
    href: "/guides/login-and-account",
    action: "راهنمای ورود و ثبت‌نام",
  },
] as const;

export default function SupportPage() {
  const contacts = getSupportContacts();

  return (
    <div className="mx-auto max-w-4xl">
      <nav aria-label="مسیر صفحه" className="mb-6 flex flex-wrap gap-2 text-sm text-muted">
        <Link href="/" className="hover:text-brand hover:underline">خانه</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">پشتیبانی</span>
      </nav>

      <header className="mb-8 rounded-lg border border-line bg-surface-sunken p-6 sm:p-8">
        <p className="mb-2 text-sm font-medium text-brand">همراه شما در خرید برنج</p>
        <h1 className="text-2xl font-bold sm:text-3xl">پشتیبانی و ارتباط با ما</h1>
        <p className="mt-4 max-w-2xl text-muted">
          برای پیگیری خرید یا پیدا کردن پاسخ یک پرسش، از موضوع‌های زیر شروع کنید.
          راهنماها به شما کمک می‌کنند مراحل خرید و امکانات حساب خود را بهتر بشناسید.
        </p>
      </header>

      <section aria-labelledby="help-choices-title">
        <h2 id="help-choices-title" className="mb-4 text-xl font-semibold">در چه زمینه‌ای راهنمایی می‌خواهید؟</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {helpChoices.map((choice) => (
            <Link
              key={choice.title}
              href={choice.href}
              className="group flex flex-col rounded-lg border border-line bg-surface p-5 transition-colors hover:border-brand"
            >
              <h3 className="text-lg font-semibold text-brand-strong">{choice.title}</h3>
              <p className="mb-4 mt-2 text-sm text-muted">{choice.description}</p>
              <span className="mt-auto text-sm font-medium text-brand group-hover:underline">{choice.action} ←</span>
            </Link>
          ))}
        </div>
      </section>

      {contacts.channels.length > 0 && (
        <section aria-labelledby="contact-title" className="mt-10 rounded-lg border border-line bg-surface p-6">
          <h2 id="contact-title" className="text-xl font-semibold">ارتباط با از دست</h2>
          <p className="mt-3 text-sm text-muted">
            برای پیگیری خرید، شماره سفارش و توضیح کوتاهی از موضوع را آماده کنید.
            کد ورود، رمز کارت و اطلاعات محرمانه پرداخت را ارسال نکنید.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {contacts.channels.map((contact) => (
              <a
                key={contact.kind}
                href={contact.href}
                className="rounded-md border border-line px-4 py-3 text-brand hover:border-brand"
                {...(contact.kind === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                <span className="block text-sm font-medium">{contact.label}</span>
                <bdi dir="ltr" className="mt-1 block break-all text-base">{contact.value}</bdi>
              </a>
            ))}
          </div>
          {contacts.hours && <p className="mt-4 text-sm text-muted">ساعات پاسخ‌گویی: {contacts.hours}</p>}
        </section>
      )}

      <section aria-labelledby="faq-title" className="mt-10">
        <h2 id="faq-title" className="mb-4 text-xl font-semibold">پرسش‌های متداول</h2>
        <div className="divide-y divide-line rounded-lg border border-line bg-surface px-5">
          <details className="py-4">
            <summary className="cursor-pointer font-medium">سفارش من را از کجا پیدا کنم؟</summary>
            <p className="mt-3 text-sm text-muted">
              با همان شماره موبایلی که خرید کرده‌اید وارد حساب شوید. در بخش «سفارش‌های من»،
              شماره سفارش را انتخاب کنید تا اقلام، نشانی ارسال و وضعیت آن را ببینید.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">کد ورود نمی‌رسد یا پذیرفته نمی‌شود؛ چه کنم؟</summary>
            <p className="mt-3 text-sm text-muted">
              شماره موبایل را بررسی کنید. کد پنج‌رقمیِ آخر را حداکثر تا دو دقیقه پس از دریافت،
              با ارقام انگلیسی و بدون فاصله وارد کنید. اگر چند بار درخواست کد داده‌اید،
              ده دقیقه صبر کنید و دوباره تلاش کنید. جزئیات بیشتر در{" "}
              <Link href="/guides/login-and-account" className="text-brand hover:underline">راهنمای ورود</Link> آمده است.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">چرا برای ورود به سبد خرید منتقل می‌شوم؟</summary>
            <p className="mt-3 text-sm text-muted">
              ورود فعلی سایت در مرحله تسویه‌حساب انجام می‌شود. اگر وارد حساب نشده‌اید و سبد شما خالی است،
              ابتدا یک محصول را به سبد اضافه کنید و سپس به تسویه‌حساب بروید.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">از حساب بانکی‌ام پول کم شده، اما سفارش پرداخت‌شده نیست.</summary>
            <p className="mt-3 text-sm text-muted">
              ابتدا وضعیت سفارش را در حساب خود بررسی کنید و پیش از روشن شدن نتیجه، پرداخت را تکرار نکنید.
              شماره سفارش، زمان پرداخت و شماره پیگیری بانکی را نگه دارید. رسید بانکی به‌تنهایی
              به معنی تأیید پرداخت سفارش نیست؛ در{" "}
              <Link href="/guides/ordering-and-payment" className="text-brand hover:underline">راهنمای پرداخت</Link>
              {" "}مراحل بررسی را بخوانید.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">چگونه درخواست بازگشت کالا ثبت کنم؟</summary>
            <p className="mt-3 text-sm text-muted">
              در حساب خود، سفارش موردنظر را باز کنید. اگر گزینه «درخواست مرجوعی» نمایش داده می‌شود،
              دلیل درخواست را ثبت کنید. پس از ثبت، نتیجه بررسی در همان صفحه قابل مشاهده است.
              ثبت درخواست به معنی تأیید بازگشت یا انجام بازپرداخت نیست.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">هزینه ارسال را چه زمانی می‌بینم؟</summary>
            <p className="mt-3 text-sm text-muted">
              پس از انتخاب نشانی در تسویه‌حساب، هزینه ارسال بر اساس مقصد و وزن سفارش نمایش داده می‌شود.
              پیش از پرداخت، جمع کالاها، تخفیف و هزینه ارسال را در خلاصه سفارش بررسی کنید.
            </p>
          </details>
          <details className="py-4">
            <summary className="cursor-pointer font-medium">اطلاعات برنجی که خریده‌ام را از کجا ببینم؟</summary>
            <p className="mt-3 text-sm text-muted">
              کد محموله روی بسته را با محموله‌های صفحه محصول تطبیق دهید و شناسنامه همان محموله را باز کنید.
              اطلاعات خاستگاه و سال برداشت در آن صفحه آمده است؛ گواهی‌های موجود نیز از همان‌جا قابل مشاهده‌اند.
            </p>
          </details>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-sunken p-5 text-sm">
        <p className="text-muted">درباره انتخاب، نگهداری و پخت برنج بیشتر بخوانید.</p>
        <Link href="/guides" className="font-medium text-brand hover:underline">همه راهنماها و مقالات ←</Link>
      </div>
    </div>
  );
}
