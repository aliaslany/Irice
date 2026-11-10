import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BrandSeal } from "../../../../components/BrandSeal";
import { formatJalaliDateTime } from "../../../../globals/date";
import { toPersianDigits } from "../../../../globals/digits";
import { formatMoney, rial } from "../../../../globals/money";
import { formatWeight, grams } from "../../../../globals/weight";
import { getOrderInvoiceData } from "../../../../modules/orders/invoice";
import { getAdminIdentity } from "../../../lib/admin";
import { getCurrentCustomer } from "../../../lib/session";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = {
  title: "فاکتور فروش (غیر رسمی) | برنج اصیل از دست",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function InvoicePage({ params }: PageProps) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const [customer, adminIdentity] = await Promise.all([
    getCurrentCustomer(),
    getAdminIdentity(),
  ]);

  if (!customer && !adminIdentity) {
    redirect(`/login?returnTo=/orders/${id}/invoice`);
  }

  let invoice;
  try {
    invoice = await getOrderInvoiceData(id, {
      customerId: customer?.id,
      isAdmin: Boolean(adminIdentity),
    });
  } catch (err: unknown) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl py-4 sm:py-8 px-2 sm:px-4 print:p-0 print:m-0 print:max-w-none">
      {/* Top screen actions (hidden when printing) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-xs print:hidden">
        <div className="flex items-center gap-2">
          <Link
            href={`/orders/${invoice.orderId}`}
            className="btn-press flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            <span>←</span>
            <span>بازگشت به سفارش</span>
          </Link>
          <Link
            href="/"
            className="btn-press rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted transition hover:bg-surface-sunken hover:text-ink"
          >
            صفحه اصلی فروشگاه
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <PrintButton />
        </div>
      </div>

      {/* Invoice Document Card */}
      <div className="relative overflow-hidden rounded-2xl border border-stone-300 bg-white p-6 sm:p-9 text-stone-900 shadow-sm print:border-none print:p-0 print:shadow-none">
        {/* Watermark Overlay for Cancelled / Pending */}
        {invoice.financial.watermarkText && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center select-none overflow-hidden z-10 print:block"
          >
            <div
              className={`transform -rotate-30 border-4 border-dashed rounded-3xl px-8 py-4 sm:px-14 sm:py-8 text-center opacity-15 sm:opacity-20 print:block print:opacity-20 transition-all ${
                invoice.financial.headerBadgeTone === "danger"
                  ? "border-red-600 text-red-700"
                  : invoice.financial.headerBadgeTone === "warning"
                  ? "border-amber-600 text-amber-800"
                  : "border-stone-400 text-stone-600"
              }`}
            >
              <span className="text-4xl sm:text-6xl md:text-7xl font-black tracking-widest whitespace-nowrap">
                {invoice.financial.watermarkText}
              </span>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="border-b-2 border-stone-800 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Right: Brand Seal & Title */}
            <div className="flex items-center gap-3">
              <BrandSeal className="h-14 w-14 sm:h-16 sm:w-16 shrink-0" />
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-stone-900 leading-tight">
                  {invoice.seller.nameFa}
                </h1>
                <p className="text-xs text-stone-600 mt-0.5">
                  عرضه مستقیم برنج اصیل ایرانی از شالیکوبی‌های شمال
                </p>
                <p className="text-[11px] text-stone-500 font-mono mt-0.5 ltr-run">
                  {invoice.seller.website}
                </p>
              </div>
            </div>

            {/* Center: Document Title */}
            <div className="text-center">
              <div
                className={`inline-block rounded-lg border-2 px-4 py-1.5 ${
                  invoice.financial.headerBadgeTone === "danger"
                    ? "border-red-500 bg-red-50/70"
                    : invoice.financial.headerBadgeTone === "warning"
                    ? "border-amber-500 bg-amber-50/70"
                    : "border-brand bg-brand/5"
                }`}
              >
                <span
                  className={`text-base sm:text-lg font-black ${
                    invoice.financial.headerBadgeTone === "danger"
                      ? "text-red-800"
                      : invoice.financial.headerBadgeTone === "warning"
                      ? "text-amber-800"
                      : "text-brand-strong"
                  }`}
                >
                  {invoice.financial.documentTitleFa}
                </span>
                <span
                  className={`block text-[11px] font-bold ${
                    invoice.financial.headerBadgeTone === "danger"
                      ? "text-red-700"
                      : invoice.financial.headerBadgeTone === "warning"
                      ? "text-amber-700"
                      : "text-stone-600"
                  }`}
                >
                  {invoice.financial.documentSubtitleFa}
                </span>
              </div>
              <div className="mt-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    invoice.financial.headerBadgeTone === "danger"
                      ? "bg-red-50 text-red-800 border-red-300"
                      : invoice.financial.headerBadgeTone === "warning"
                      ? "bg-amber-50 text-amber-800 border-amber-300"
                      : "bg-emerald-50 text-emerald-800 border-emerald-300"
                  }`}
                >
                  {invoice.financial.headerBadgeFa}
                </span>
              </div>
            </div>

            {/* Left: Metadata */}
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-xs space-y-1.5 min-w-[190px]">
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-500">شماره فاکتور:</span>
                <strong className="font-mono text-sm font-bold text-stone-900 ltr-run">
                  {invoice.orderNumber}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-500">تاریخ صدور:</span>
                <span className="font-medium text-stone-800">
                  {formatJalaliDateTime(invoice.issueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-500">وضعیت پرداخت:</span>
                <span
                  className={`font-bold ${
                    invoice.financial.paymentStatusTone === "danger"
                      ? "text-red-700"
                      : invoice.financial.paymentStatusTone === "warning"
                      ? "text-amber-700"
                      : "text-emerald-700"
                  }`}
                >
                  {invoice.financial.paymentStatusFa}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Seller & Buyer Information */}
        <section className="my-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Seller Box */}
          <div className="rounded-xl border border-stone-300 bg-stone-50/50 p-4 leading-relaxed">
            <div className="border-b border-stone-200 pb-2 mb-2 font-bold text-stone-900 flex items-center justify-between">
              <span>🏢 مشخصات فروشنده</span>
              <span className="text-[11px] font-normal text-stone-500">فروشگاه آنلاین</span>
            </div>
            <div className="space-y-1 text-stone-700">
              <p>
                <strong className="text-stone-900">{invoice.seller.legalTitleFa}</strong>
              </p>
              <p>
                <span className="text-stone-500">نشانی پستی: </span>
                {invoice.seller.addressFa}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                <span>
                  <span className="text-stone-500">کد پستی: </span>
                  <strong className="font-mono">{invoice.seller.postalCodeFa}</strong>
                </span>
                <span>
                  <span className="text-stone-500">پشتیبانی: </span>
                  <strong className="font-mono">{invoice.seller.phonePrimaryFa}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Buyer Box */}
          <div className="rounded-xl border border-stone-300 bg-stone-50/50 p-4 leading-relaxed">
            <div className="border-b border-stone-200 pb-2 mb-2 font-bold text-stone-900 flex items-center justify-between">
              <span>👤 مشخصات خریدار / گیرنده</span>
              <span className="text-[11px] font-normal text-stone-500">مشتری حقیقی</span>
            </div>
            <div className="space-y-1 text-stone-700">
              <p>
                <strong className="text-stone-900">{invoice.buyer.name}</strong>
              </p>
              <p>
                <span className="text-stone-500">نشانی تحویل: </span>
                {invoice.buyer.province && `${invoice.buyer.province}، `}
                {invoice.buyer.city && `${invoice.buyer.city}، `}
                {invoice.buyer.address}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                <span>
                  <span className="text-stone-500">شماره تماس: </span>
                  <strong className="font-mono">{toPersianDigits(invoice.buyer.mobile)}</strong>
                </span>
                <span>
                  <span className="text-stone-500">روش ارسال: </span>
                  <strong>{invoice.shippingMethodTitle}</strong>
                </span>
              </div>
              {invoice.buyer.shippingTrackingCode && (
                <div className="pt-1">
                  <span className="text-stone-500">کد رهگیری پستی: </span>
                  <strong className="font-mono font-bold text-brand-strong ltr-run">
                    {invoice.buyer.shippingTrackingCode}
                  </strong>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Items Table */}
        <section className="my-5 overflow-x-auto">
          <table className="w-full border-collapse border border-stone-300 text-xs sm:text-sm">
            <thead>
              <tr className="bg-stone-100 text-stone-800 text-center font-bold">
                <th className="border border-stone-300 p-2.5 w-10">ردیف</th>
                <th className="border border-stone-300 p-2.5 text-right">شرح کالا و مشخصات بسته</th>
                <th className="border border-stone-300 p-2.5 w-28">شناسه محموله (بچ)</th>
                <th className="border border-stone-300 p-2.5 w-24">وزن واحد</th>
                <th className="border border-stone-300 p-2.5 w-16">تعداد</th>
                <th className="border border-stone-300 p-2.5 w-24">وزن کل</th>
                <th className="border border-stone-300 p-2.5 w-32">قیمت واحد (تومان)</th>
                <th className="border border-stone-300 p-2.5 w-32">مبلغ کل (تومان)</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line, idx) => (
                <tr key={line.id} className="text-center hover:bg-stone-50/50">
                  <td className="border border-stone-300 p-2 font-mono text-stone-600">
                    {toPersianDigits(String(idx + 1))}
                  </td>
                  <td className="border border-stone-300 p-2 text-right">
                    <strong className="text-stone-900 font-semibold">{line.varietyNameFa}</strong>
                    <span className="block text-[11px] text-stone-500 mt-0.5">
                      بسته‌بندی زیپ‌کیپ سنتی — {formatWeight(grams(line.packSizeG))}
                    </span>
                  </td>
                  <td className="border border-stone-300 p-2 font-mono text-xs text-stone-700 ltr-run">
                    {line.lotCode}
                  </td>
                  <td className="border border-stone-300 p-2">
                    {formatWeight(grams(line.packSizeG))}
                  </td>
                  <td className="border border-stone-300 p-2 font-bold text-stone-900 font-mono text-sm">
                    {toPersianDigits(String(line.packs))}
                  </td>
                  <td className="border border-stone-300 p-2">
                    {formatWeight(grams(line.lineWeightG))}
                  </td>
                  <td className="border border-stone-300 p-2 font-mono">
                    {formatMoney(rial(line.unitPriceRial), { withLabel: false })}
                  </td>
                  <td className="border border-stone-300 p-2 font-mono font-bold text-stone-900">
                    {formatMoney(rial(line.lineTotalRial), { withLabel: false })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Financial Summary & Total */}
        <section className="my-5 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {/* Total in Words */}
          <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-4 text-xs leading-relaxed">
            <span className="text-stone-500 block mb-1">مبلغ کل به حروف:</span>
            <strong className="text-sm sm:text-base font-bold text-brand-strong block">
              {invoice.totalTomanInWords}
            </strong>
            <p className="text-[11px] text-stone-500 mt-2">
              وزن خالص سفارش: <strong>{toPersianDigits(String(invoice.totalWeightKg))} کیلوگرم</strong>
            </p>
          </div>

          {/* Breakdown Box */}
          <div className="rounded-xl border border-stone-300 bg-white text-xs divide-y divide-stone-200">
            <div className="flex justify-between p-2.5">
              <span className="text-stone-600">جمع کل کالاها:</span>
              <span className="font-mono font-semibold text-stone-800">
                {new Intl.NumberFormat("fa-IR").format(invoice.subtotalToman)} تومان
              </span>
            </div>
            {invoice.discountToman > 0 && (
              <div className="flex justify-between p-2.5 text-emerald-700 bg-emerald-50/40">
                <span>تخفیف ویژه / کوپن:</span>
                <span className="font-mono font-bold">
                  −{new Intl.NumberFormat("fa-IR").format(invoice.discountToman)} تومان
                </span>
              </div>
            )}
            <div className="flex justify-between p-2.5">
              <span className="text-stone-600">
                هزینه بسته‌بندی و ارسال ({invoice.shippingMethodTitle}):
              </span>
              <span className="font-medium text-stone-800">
                {invoice.isFreight ? (
                  "پس‌کرایه (پرداخت در مقصد)"
                ) : invoice.shippingFeeToman === 0 ? (
                  <span className="text-emerald-700 font-bold">رایگان</span>
                ) : (
                  <span className="font-mono">
                    {new Intl.NumberFormat("fa-IR").format(invoice.shippingFeeToman)} تومان
                  </span>
                )}
              </span>
            </div>
            <div className="flex justify-between p-3 bg-stone-100/80 text-sm font-bold border-t-2 border-stone-400">
              <span className="text-stone-900">مبلغ نهایی قابل پرداخت:</span>
              <span className="font-mono text-base text-brand-strong">
                {new Intl.NumberFormat("fa-IR").format(invoice.totalToman)} تومان
              </span>
            </div>
          </div>
        </section>

        {/* Footer: QR Code, Payment Details & Official Stamp */}
        <footer className="mt-6 pt-5 border-t-2 border-stone-300 grid grid-cols-1 md:grid-cols-3 gap-4 items-center text-xs">
          {/* 1. QR Code Box */}
          {invoice.topProductQr ? (
            <div className="flex items-center gap-3.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <img
                src={invoice.topProductQr.qrDataUrl}
                alt={`QR کد برنج ${invoice.topProductQr.varietyNameFa}`}
                width={88}
                height={88}
                className="rounded-lg border border-stone-300 bg-white p-1 shrink-0"
              />
              <div className="space-y-1">
                <span className="font-bold text-stone-900 block text-[11px]">
                  📱 اصالت و خرید مجدد
                </span>
                <p className="text-[11px] text-stone-600 leading-snug">
                  اسکن جهت مشاهده شناسنامه آزمایشگاهی و سفارش مجدد برنج{" "}
                  <strong>{invoice.topProductQr.varietyNameFa}</strong>
                </p>
                <span className="text-[10px] text-stone-400 block font-mono">
                  (بیشترین تعداد در سفارش: {toPersianDigits(String(invoice.topProductQr.packs))} بسته)
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-center text-stone-400">
              بدون اقلام
            </div>
          )}

          {/* 2. Payment Settlement Box */}
          <div
            className={`rounded-xl border p-3.5 space-y-1.5 text-stone-700 ${
              invoice.financial.settlementStatusTone === "danger"
                ? "border-red-200 bg-red-50/40"
                : invoice.financial.settlementStatusTone === "warning"
                ? "border-amber-200 bg-amber-50/40"
                : "border-emerald-200 bg-emerald-50/40"
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-bold text-xs ${
                invoice.financial.settlementStatusTone === "danger"
                  ? "text-red-900"
                  : invoice.financial.settlementStatusTone === "warning"
                  ? "text-amber-900"
                  : "text-emerald-900"
              }`}
            >
              <span>💳</span>
              <span>{invoice.financial.settlementBoxTitleFa}</span>
            </div>
            {invoice.payment?.providerNameFa && (
              <p className="text-[11px]">
                درگاه: <strong>{invoice.payment.providerNameFa}</strong>
              </p>
            )}
            {invoice.payment?.refId && (
              <p className="text-[11px]">
                شماره مرجع / پیگیری:{" "}
                <strong className="font-mono text-stone-900 ltr-run">
                  {invoice.payment.refId}
                </strong>
              </p>
            )}
            {invoice.payment?.authority && (
              <p className="text-[11px]">
                شناسه پرداخت / Authority:{" "}
                <strong className="font-mono text-stone-900 ltr-run">
                  {invoice.payment.authority}
                </strong>
              </p>
            )}
            {invoice.payment?.verifiedAt && (
              <p className="text-[11px]">
                زمان تأیید تراکنش:{" "}
                <strong className="font-mono text-stone-900">
                  {formatJalaliDateTime(invoice.payment.verifiedAt)}
                </strong>
              </p>
            )}
            <p className="text-[11px]">
              وضعیت:{" "}
              <strong
                className={
                  invoice.financial.settlementStatusTone === "danger"
                    ? "text-red-700"
                    : invoice.financial.settlementStatusTone === "warning"
                    ? "text-amber-700"
                    : "text-emerald-700"
                }
              >
                {invoice.financial.settlementStatusFa}
              </strong>
            </p>
            {invoice.financial.settlementNoteFa && (
              <p
                className={`text-[10px] leading-relaxed border-t pt-1.5 mt-1 ${
                  invoice.financial.settlementStatusTone === "danger"
                    ? "text-red-700/90 border-red-200/60"
                    : invoice.financial.settlementStatusTone === "warning"
                    ? "text-amber-700/90 border-amber-200/60"
                    : "text-emerald-800/90 border-emerald-200/60"
                }`}
              >
                {invoice.financial.settlementNoteFa}
              </p>
            )}
          </div>

          {/* 3. Official Digital Stamp */}
          <div className="flex flex-col items-center justify-center p-3 text-center">
            <div
              className={`w-44 rounded-2xl border-2 border-dashed p-2.5 transform -rotate-1 ${
                invoice.financial.stampTone === "danger"
                  ? "border-red-700/80 text-red-800 bg-red-50/20"
                  : invoice.financial.stampTone === "warning"
                  ? "border-amber-600/80 text-amber-800 bg-amber-50/20"
                  : "border-emerald-700/80 text-emerald-800 bg-emerald-50/20"
              }`}
            >
              <span
                className={`block text-[10px] font-bold tracking-wider ${
                  invoice.financial.stampTone === "danger"
                    ? "text-red-600"
                    : invoice.financial.stampTone === "warning"
                    ? "text-amber-600"
                    : "text-emerald-600"
                }`}
              >
                {invoice.financial.stampTitleFa}
              </span>
              <strong
                className={`block text-xs font-black my-0.5 ${
                  invoice.financial.stampTone === "danger"
                    ? "text-red-900"
                    : invoice.financial.stampTone === "warning"
                    ? "text-amber-900"
                    : "text-emerald-900"
                }`}
              >
                فروشگاه اینترنتی از دست
              </strong>
              <span
                className={`block text-[10px] font-bold ${
                  invoice.financial.stampTone === "danger"
                    ? "text-red-700"
                    : invoice.financial.stampTone === "warning"
                    ? "text-amber-700"
                    : "text-emerald-700"
                }`}
              >
                {invoice.financial.stampStatusFa}
              </span>
              <span
                className={`block text-[9px] font-mono mt-0.5 ${
                  invoice.financial.stampTone === "danger"
                    ? "text-red-600/70"
                    : invoice.financial.stampTone === "warning"
                    ? "text-amber-600/70"
                    : "text-emerald-600/70"
                }`}
              >
                azdast.ir
              </span>
            </div>
            <span className="text-[10px] text-stone-400 mt-1">
              {invoice.financial.stampSubtextFa || "مهر دیجیتال فروشگاه"}
            </span>
          </div>
        </footer>

        {/* Guarantees Note */}
        <div className="mt-5 border-t border-stone-200 pt-3 text-center text-[11px] text-stone-500 leading-relaxed">
          این فاکتور غیر رسمی جهت شفافیت، استناد خرید و ثبت سفارش صادر شده است. هر کیسه برنج دارای شناسنامه آزمایشگاهی اصالت، خلوص تضمین‌شده و ۱۰ روز ضمانت بازگشت بی‌قیدوشرط پخت است.
        </div>
      </div>
    </div>
  );
}
