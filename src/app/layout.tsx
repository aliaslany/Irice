import type { Metadata, Viewport } from "next";
import { StorefrontFrame } from "../components/StorefrontFrame";
import { EnamadBadge } from "../components/EnamadBadge";
import { StorefrontHeader } from "../components/StorefrontHeader";
import { DEFAULT_LOCALE } from "../globals/i18n";
import { htmlAttributes } from "../globals/rtl";
import { SITE_URL } from "../globals/site";
import { OPEN_GRAPH_BASE, SITE_NAME_FA, SITE_TAGLINE_FA } from "../modules/seo/structured-data";
import { RiceFieldFooterAnimation } from "../components/RiceFieldFooterAnimation";
import { OfficialSocialLinks } from "../components/SocialBrandButtons";
import { SUPPORT_CONTACTS } from "../modules/support/contacts";
import { AnalyticsTracker } from "../components/AnalyticsTracker";
import { RICE_CATEGORIES } from "../modules/catalog/categories";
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
  const attrs = htmlAttributes(DEFAULT_LOCALE);
  return (
    <html {...attrs}>
      <head>
        {/* Google tag (gtag.js) */}
        <script async src="https://www.googletagmanager.com/gtag/js?id=G-DRRWVFPSNB" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());

              gtag('config', 'G-DRRWVFPSNB');
            `,
          }}
        />
      </head>
      <body className="bg-bg text-ink antialiased selection:bg-brand/15 selection:text-brand-strong">
        <AnalyticsTracker type="utm_capture" />
        <StorefrontFrame
          header={<StorefrontHeader />}
          footer={
            <div className="mt-20">
              <RiceFieldFooterAnimation />

              <footer className="bg-surface-sunken/90 text-ink border-t border-line/50 backdrop-blur-xs">
                <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-8 px-4 py-12">
                  <div className="min-w-0 flex-1 basis-80 text-sm">
                    <div className="mb-3 flex items-center gap-2.5">
                      <span className="text-xl font-extrabold text-brand-strong">{SITE_NAME_FA}</span>
                      <span className="border-r border-line pr-2.5 text-xs text-muted">{SITE_TAGLINE_FA}</span>
                    </div>
                    <p className="max-w-xl text-xs leading-relaxed text-muted">
                      پیوند بی‌واسطه شالیزارهای فریدونکنار و آستانه با سفره‌های اصیل ایرانی. هر کیسه برنج دارای شناسنامه آزمایشگاهی، تضمین خلوص بدون ناخالصی، و ۱۰ روز ضمانت بازگشت بی‌قیدوشرط در صورت عدم رضایت از پخت است.
                    </p>

                    <nav aria-label="دسترسی سریع" className="mt-5 flex flex-wrap items-center gap-3 text-xs font-medium text-muted">
                      <a href="/support" className="text-brand hover:text-brand-strong hover:underline">پشتیبانی و ثبت شکایات</a>
                      <span className="text-muted/40">·</span>
                      <a href="/guides#passport" className="hover:text-brand-strong hover:underline">استعلام شناسنامه محموله</a>
                      <span className="text-muted/40">·</span>
                      <a href="/login" className="hover:text-brand-strong hover:underline">ورود به حساب کاربری</a>
                    </nav>

                    <nav aria-label="دسته‌بندی برنج‌های ایرانی" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
                      <span className="font-semibold text-ink/80">دسته‌بندی‌ها:</span>
                      {RICE_CATEGORIES.map((category) => (
                        <a
                          key={category.slug}
                          href={`/category/${category.slug}`}
                          className="hover:text-brand-strong hover:underline"
                        >
                          {category.navLabel}
                        </a>
                      ))}
                    </nav>
                  </div>

                  <div className="flex flex-col gap-3 text-xs text-muted">
                    <div className="flex items-center justify-between gap-3 sm:gap-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-muted">شماره تماس اصلی:</span>
                          <a href={SUPPORT_CONTACTS.phonePrimaryTel} dir="ltr" className="font-bold text-brand-strong hover:underline">
                            {SUPPORT_CONTACTS.phonePrimaryFa}
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-muted">شماره تماس دوم:</span>
                          <a href={SUPPORT_CONTACTS.phoneSecondaryTel} dir="ltr" className="font-bold text-brand-strong hover:underline">
                            {SUPPORT_CONTACTS.phoneSecondaryFa}
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-muted">مکاتبات سازمانی:</span>
                          <a href={`mailto:${SUPPORT_CONTACTS.email}`} dir="ltr" className="text-brand-strong hover:underline">
                            {SUPPORT_CONTACTS.email}
                          </a>
                        </div>
                      </div>
                      <EnamadBadge compact />
                    </div>
                    <div className="mt-1">
                      <OfficialSocialLinks />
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
