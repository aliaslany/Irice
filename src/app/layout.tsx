import type { Metadata, Viewport } from "next";
import { StorefrontFrame } from "../components/StorefrontFrame";
import { EnamadBadge } from "../components/EnamadBadge";
import { HeaderClient } from "../components/HeaderClient";
import { DEFAULT_LOCALE } from "../globals/i18n";
import { htmlAttributes } from "../globals/rtl";
import { SITE_URL } from "../globals/site";
import { OPEN_GRAPH_BASE, SITE_NAME_FA, SITE_TAGLINE_FA } from "../modules/seo/structured-data";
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
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-4 sm:py-5">
            <div className="shrink-0">
              <p className="text-sm font-medium text-brand sm:text-base">{SITE_TAGLINE_FA}</p>
              <a href="/" className="mt-1 inline-block text-4xl font-bold leading-tight text-brand-strong sm:text-5xl">
                {SITE_NAME_FA}
              </a>
            </div>
            <HeaderClient />
          </div>
        </header>
        } footer={
        <footer className="mt-16 border-t border-line bg-surface">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-6 px-4 py-8">
            <div className="min-w-0 flex-1 basis-64 text-sm text-muted">
              <p>ضمانت بازگشت کالا تا ۱۰ روز پس از تحویل.</p>
              <p className="mt-2">
                روی هر کیسه یک کد محموله چاپ شده است؛ با آن می‌توانید خاستگاه، سال برداشت و گواهی
                آزمایشگاهی همان محموله را ببینید.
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
              </nav>
            </div>
            <EnamadBadge />
          </div>
        </footer>
        }>{children}</StorefrontFrame>
      </body>
    </html>
  );
}
