import type { Metadata } from "next";
import { GUIDE_ARTICLES } from "../../modules/help/content";
import { OPEN_GRAPH_BASE } from "../../modules/seo/structured-data";
import { GuideList } from "./GuideList";
import { BuyingGuideSection } from "../../components/BuyingGuideSection";

const title = "راهنمای خرید و استفاده از برنج";
const description = "راهنمای انتخاب، پخت و نگهداری برنج، شناخت شناسنامه محموله و پاسخ به پرسش‌های خرید، پرداخت، ارسال و مرجوعی در از دست.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/guides" },
  openGraph: { ...OPEN_GRAPH_BASE, title, description, url: "/guides" },
};

export default function GuidesPage() {
  return (
    <div>
      <section className="mb-8 max-w-3xl">
        <p className="mb-2 text-sm font-medium text-brand">راهنمای مشتریان از دست</p>
        <h1 className="text-3xl font-bold">از انتخاب برنج تا پیگیری سفارش</h1>
        <p className="mt-3 text-muted">
          برای خرید آگاهانه، پخت بهتر و نگهداری درست برنج، از این راهنماها شروع کنید.
          پاسخ پرسش‌های مربوط به حساب کاربری، پرداخت و بازگشت کالا را هم همین‌جا پیدا می‌کنید.
        </p>
      </section>

      <BuyingGuideSection className="mb-12" />

      <h2 className="mb-4 text-xl font-bold">مقالات تخصصی شناخت، پخت و نگهداری</h2>
      <GuideList articles={GUIDE_ARTICLES} />

      <section className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-surface-sunken p-5">
        <div>
          <h2 className="font-semibold">برای سفارش خودتان راهنمایی می‌خواهید؟</h2>
          <p className="mt-1 text-sm text-muted">از مسیرهای پیگیری سفارش و پاسخ به پرسش‌های رایج استفاده کنید.</p>
        </div>
        <a href="/support" className="inline-block rounded-md bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-strong">
          مراجعه به پشتیبانی
        </a>
      </section>
    </div>
  );
}
