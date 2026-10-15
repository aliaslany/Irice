import type { Metadata, Viewport } from "next";
import { StorefrontFrame } from "../components/StorefrontFrame";
import { EnamadBadge } from "../components/EnamadBadge";
import { HeaderClient } from "../components/HeaderClient";
import { DEFAULT_LOCALE } from "../globals/i18n";
import { htmlAttributes } from "../globals/rtl";
import { SITE_URL } from "../globals/site";
import { OPEN_GRAPH_BASE, SITE_NAME_FA, SITE_TAGLINE_FA } from "../modules/seo/structured-data";
import { RiceFieldFooterAnimation } from "../components/RiceFieldFooterAnimation";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME_FA} | ${SITE_TAGLINE_FA}`,
    template: `%s | ${SITE_NAME_FA}`,
  },
  description:
    "برنج ایرانی درجه یک، مستقیم از شالیزار و کارخانه. هر کیسه با شناسنامه محموله: خاستگاه، سال برداشت و گواهی آزمایشگاهی.",
  applicationName: SITE_NAME_FA,
  keywords: ["برنج ایرانی", "خرید برنج", "خرید آنلاین برنج", "برنج شمال", "برنج مستقیم از کارخانه", "شناسنامه محموله"],
  openGraph: OPEN_GRAPH_BASE,
  twitter: { card: "summary" },
  // Long runs of Persian digits (prices, lot codes, mobile numbers) get
  // auto-linked as phone numbers by mobile Safari otherwise.
  formatDetection: { telephone: false, email: false, address: false },
  robots: { index: true, follow: true },
};

/** Browser chrome matches the page background — the same values as --color-bg in both themes. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#14130f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html {...htmlAttributes(DEFAULT_LOCALE)}>
      <body className="bg-bg text-ink">
        <StorefrontFrame header={
        <header className="sticky top-0 z-40 border-b border-line bg-surface/92 backdrop-blur-md transition-all shadow-xs">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:py-4">
            <div className="shrink-0 flex items-center gap-3">
              <a href="/" className="group flex items-center gap-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white shadow-xs group-hover:bg-brand-strong transition">
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v18m0-18C8.5 7 5 12 5 17c0 2.5 1.5 4 3.5 4 3 0 3.5-3 3.5-3s.5 3 3.5 3c2 0 3.5-1.5 3.5-4 0-5-3.5-10-7-14z" />
                  </svg>
                </div>
                <div>
                  <span className="block text-xl sm:text-2xl font-bold leading-tight text-brand-strong">
                    {SITE_NAME_FA}
                  </span>
                  <span className="block text-[11px] font-medium text-brand/80">
                    {SITE_TAGLINE_FA}
                  </span>
                </div>
              </a>
            </div>
            <HeaderClient />
          </div>
        </header>
        } footer={
        <div className="mt-16">
          <RiceFieldFooterAnimation />
          <footer className="border-t border-line bg-surface">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-6 px-4 py-8">
              <div className="min-w-0 flex-1 basis-64 text-sm text-muted">
                <div className="flex items-center gap-2 text-ink font-bold mb-2">
                  <span>🌾 {SITE_NAME_FA}</span>
                  <span className="text-xs font-normal text-muted">— عرضه مستقیم برنج ایرانی با شناسنامه محموله</span>
                </div>
                <p>ضمانت بازگشت کالا تا ۱۰ روز پس از تحویل در صورت عدم رضایت از پخت یا کیفیت.</p>
                <p className="mt-2">
                  روی هر کیسه یک کد محموله چاپ شده است؛ با آن می‌توانید خاستگاه، سال برداشت و گواهی
                  آزمایشگاهی همان محموله را آنلاین ببینید.
                </p>
                <p className="mt-3">
                  ارتباط با ما: {" "}
                  <a href="mailto:info@azdast.ir" dir="ltr" className="inline-block text-brand-strong underline underline-offset-4">
                    info@azdast.ir
                  </a>
                </p>
                <nav aria-label="لینک‌های راهنمای مشتریان" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-brand">
                  <a href="/guides" className="hover:underline">راهنمای خرید و نگهداری برنج</a>
                  <a href="/support" className="hover:underline">پشتیبانی</a>
                  <a href="/login" className="hover:underline">ورود به حساب کاربری</a>
                </nav>
              </div>
              <EnamadBadge />
            </div>
          </footer>
        </div>
        }>{children}</StorefrontFrame>
      </body>
    </html>
  );
}
