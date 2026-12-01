import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_GRAPH_BASE, SITE_NAME_FA } from "../../modules/seo/structured-data";
import { getSupportContacts } from "../../modules/support/contacts";
import { OfficialSocialLinks } from "../../components/SocialBrandButtons";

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
    description: "مراحل خرید، ثبت سفارش، انتخاب روش تحویل و نکات خرید مطمئن در سامانه از دست را بخوانید.",
    href: "/guides/complete-iranian-rice-guide",
    action: "راهنمای جامع خرید",
  },
  {
    title: "ورود به حساب",
    description: "درباره ورود با شماره موبایل، دریافت کد تأیید و دسترسی دوباره به حساب راهنمایی بگیرید.",
    href: "#faq-title",
    action: "مشاهده پرسش‌های ورود",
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

      <header className="mb-8 rounded-2xl border border-line/70 bg-surface-sunken/60 p-6 sm:p-8 shadow-xs">
        <p className="mb-2 text-xs font-bold text-accent uppercase tracking-wider">همراه شما در انتخاب و پخت برنج اصیل</p>
        <h1 className="text-2xl font-extrabold sm:text-3xl text-ink">پشتیبانی و ارتباط با «از دست»</h1>
        <p className="mt-3 max-w-2xl text-xs sm:text-sm text-muted leading-relaxed">
          برای پیگیری خرید، استعلام شناسنامه محموله، مشاوره انتخاب رقم یا ثبت درخواست مرجوعی، از موضوع‌های زیر استفاده کنید یا با کارشناسان ما تماس بگیرید.
        </p>
      </header>

      <section aria-labelledby="help-choices-title">
        <h2 id="help-choices-title" className="mb-4 text-xl font-bold text-ink">در چه زمینه‌ای راهنمایی می‌خواهید؟</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {helpChoices.map((choice) => (
            <Link
              key={choice.title}
              href={choice.href}
              className="group flex flex-col rounded-2xl border border-line/70 bg-surface p-6 shadow-xs transition-all hover:border-accent hover:shadow-luxury"
            >
              <h3 className="text-base font-bold text-brand-strong group-hover:text-brand">{choice.title}</h3>
              <p className="mb-4 mt-2 text-xs text-muted leading-relaxed">{choice.description}</p>
              <span className="mt-auto text-xs font-bold text-brand group-hover:underline flex items-center gap-1">
                <span>{choice.action}</span>
                <span>←</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {contacts.channels.length > 0 && (
        <section aria-labelledby="contact-title" className="mt-10 rounded-2xl border border-line/70 bg-surface p-6 sm:p-8 shadow-xs">
          <h2 id="contact-title" className="text-xl font-bold text-ink">راه‌های ارتباط مستقیم</h2>
          <p className="mt-2 text-xs text-muted leading-relaxed">
            برای پیگیری سریع‌تر، شماره سفارش خود را در دسترس داشته باشید.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {contacts.channels.map((contact) => (
              <a
                key={contact.kind}
                href={contact.href}
                className="btn-press rounded-xl border border-line/70 bg-surface-sunken/40 px-4 py-3.5 text-brand transition-all hover:border-brand hover:bg-surface"
                {...(contact.kind === "whatsapp" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                <span className="block text-xs font-bold text-ink">{contact.label}</span>
                <bdi dir="ltr" className="mt-1 block break-all text-sm font-semibold text-brand-strong">{contact.value}</bdi>
              </a>
            ))}
          </div>
          <div className="mt-6 border-t border-line/60 pt-5">
            <p className="mb-3 text-xs font-bold text-ink">شبکه‌ها و غرفه رسمی ما:</p>
            <OfficialSocialLinks />
          </div>
          {contacts.hours && <p className="mt-4 text-xs text-muted font-medium">ساعات پاسخ‌گویی تلفنی: {contacts.hours}</p>}
        </section>
      )}

      <section aria-labelledby="faq-title" className="mt-10">
        <h2 id="faq-title" className="mb-4 text-xl font-bold text-ink">پرسش‌های متداول خریداران</h2>
        <div className="divide-y divide-line/60 rounded-2xl border border-line/70 bg-surface px-6 shadow-xs">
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
              ده دقیقه صبر کنید و دوباره تلاش کنید. برای دریافت کد جدید می‌توانید دوباره به{" "}
              <Link href="/login" className="text-brand hover:underline">صفحه ورود با شماره موبایل</Link> مراجعه کنید.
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
              <Link href="/guides/complete-iranian-rice-guide" className="text-brand hover:underline">راهنمای جامع خرید</Link>
              {" "}نکات خرید و پیگیری را بخوانید.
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
