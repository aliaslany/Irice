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
    "برنج اصیل ایرانی، مستقیم از شالیزار و کارخانه. هر کیسه با شناسنامه محموله: خاستگاه، سال برداشت و گواهی آزمایشگاهی خلوص.",
  applicationName: SITE_NAME_FA,
  keywords: ["برنج ایرانی", "خرید برنج", "خرید آنلاین برنج", "برنج شمال", "برنج مستقیم از کارخانه", "شناسنامه محموله"],
  openGraph: OPEN_GRAPH_BASE,
  twitter: { card: "summary" },
  formatDetection: { telephone: false, email: false, address: false },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfbf8" },
    { media: "(prefers-color-scheme: dark)", color: "#14130f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html {...htmlAttributes(DEFAULT_LOCALE)}>
      <body className="bg-bg text-ink">
        <StorefrontFrame
          header={<HeaderClient />}
          footer={
            <div className="mt-20">
              {/* Seamless Watercolor Northern Paddy Landscape */}
              <RiceFieldFooterAnimation />

              {/* Seamlessly Integrated Harmonious Footer */}
              <footer className="border-t border-line/40 bg-[#f4f1ea]/80 text-ink backdrop-blur-xs">
                <div className="mx-auto flex max-w-5xl flex-wrap items-start justify-between gap-8 px-4 py-10">
                  <div className="min-w-0 flex-1 basis-80 text-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xl font-extrabold text-brand-strong">{SITE_NAME_FA}</span>
                      <span className="text-xs text-muted border-r border-line/80 pr-2">{SITE_TAGLINE_FA}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-muted max-w-xl">
                      پیوند بی‌واسطه شالیزارهای فریدونکنار و آستانه با سفره‌های اصیل ایرانی. هر کیسه برنج دارای شناسنامه آزمایشگاهی، تضمین خلوص بدون ناخالصی، و ۱۰ روز ضمانت بازگشت بی‌قیدوشرط در صورت عدم رضایت از پخت است.
                    </p>

                    <nav aria-label="لینک‌های راهنمای مشتریان" className="mt-5 flex flex-wrap items-center gap-3 text-xs font-semibold text-brand">
                      <a href="/guides" className="hover:text-brand-strong hover:underline">راهنمای خرید و نگهداری</a>
                      <span className="text-muted/40">·</span>
                      <a href="/guides#passport" className="hover:text-brand-strong hover:underline">استعلام شناسنامه محموله</a>
                      <span className="text-muted/40">·</span>
                      <a href="/support" className="hover:text-brand-strong hover:underline">پشتیبانی و ثبت شکایات</a>
                      <span className="text-muted/40">·</span>
                      <a href="/login" className="hover:text-brand-strong hover:underline">ورود به حساب کاربری</a>
                    </nav>
                  </div>

                  <div className="flex flex-col gap-3 text-xs text-muted">
                    <div className="flex items-center gap-2">
                      <span className="text-muted font-medium">سفارش و مشاوره تلفنی:</span>
                      <a href="tel:02188223344" dir="ltr" className="font-bold text-brand-strong hover:underline">
                        ۰۲۱ - ۸۸ ۲۲ ۳۳ ۴۴
                      </a>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted font-medium">مکاتبات سازمانی:</span>
                      <a href="mailto:info@azdast.ir" dir="ltr" className="text-brand-strong hover:underline">
                        info@azdast.ir
                      </a>
                    </div>
                    <div className="mt-2">
                      <EnamadBadge />
                    </div>
                  </div>
                </div>

                <div className="border-t border-line/30 py-4 text-center text-[11px] text-muted">
                  تمام حقوق برای سامانه «{SITE_NAME_FA}» محفوظ است · عرضه مستقیم برنج اصیل ایرانی
                </div>
              </footer>
            </div>
          }
        >
          {children}
        </StorefrontFrame>
      </body>
    </html>
  );
}
