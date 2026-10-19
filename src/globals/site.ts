/**
 * The public site origin, used for absolute URLs in metadata, the sitemap,
 * robots.txt and structured data. The one place the production domain is
 * written down — SITE_URL from the environment always wins.
 */
export const SITE_URL = process.env.SITE_URL ?? "https://azdast.ir";

export const SITE_METADATA = {
  nameFa: "از دست",
  titleTemplate: "%s | از دست — برنج اصیل ایرانی مستقیم از شالیکوبی",
  defaultTitle: "از دست | خرید مستقیم برنج اصیل ایرانی با شناسنامه محموله",
  descriptionFa:
    "در سامانه «از دست»، برنج خالص و یکدست شمال را با کد رهگیری محموله، نام شالیکار، تاریخ دقیق تبدیل و ضمانت ۱۰ روزه پخت بدون واسطه تهیه کنید.",
  supportPhonePrimary: "09917540350",
  supportPhoneSecondary: "09922434338",
};

