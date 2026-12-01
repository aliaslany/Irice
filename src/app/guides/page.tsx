import type { Metadata } from "next";
import { listGuideArticles } from "../../modules/help/content";
import { OPEN_GRAPH_BASE } from "../../modules/seo/structured-data";
import { GuideList } from "./GuideList";
import { BuyingGuideSection } from "../../components/BuyingGuideSection";

export const dynamic = "force-dynamic";

const title = "راهنمای خرید و استفاده از برنج";
const description = "راهنمای انتخاب، پخت و نگهداری برنج، شناخت شناسنامه محموله و پاسخ به پرسش‌های خرید، پرداخت، ارسال و مرجوعی در از دست.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/guides" },
  openGraph: { ...OPEN_GRAPH_BASE, title, description, url: "/guides" },
};

export default async function GuidesPage() {
  const articles = await listGuideArticles();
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

      <div id="passport">
        <div id="shipping">
          <BuyingGuideSection className="mb-12" />
        </div>
      </div>

      <h2 className="mb-4 text-xl font-bold">مقالات تخصصی شناخت، پخت و نگهداری</h2>
      <GuideList articles={articles} />

      <section className="mt-12 flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-line/70 bg-surface-sunken/60 p-6 sm:p-8 shadow-xs">
        <div>
          <h2 className="text-lg font-bold text-ink">برای انتخاب رقم یا سفارش خودتان راهنمایی می‌خواهید؟</h2>
          <p className="mt-1.5 text-xs text-muted">کارشناسان برنج از دست آماده پاسخگویی به پرسش‌ها و راهنمایی شما هستند.</p>
        </div>
        <a href="/support" className="btn-press inline-block rounded-xl bg-brand px-6 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-strong">
          ارتباط با پشتیبانی
        </a>
      </section>
    </div>
  );
}
