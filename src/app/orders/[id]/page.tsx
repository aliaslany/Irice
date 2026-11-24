import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "../../../db/client";
import { orderLines, orders, payments, shippingMethods } from "../../../db/schema/index";
import { badgeDefinition } from "../../../modules/loyalty/badges";
import { Price, Weight } from "../../../components/primitives";
import { formatJalali } from "../../../globals/date";
import { toPersianDigits } from "../../../globals/digits";
import { getCurrentCustomer } from "../../lib/session";
import { cancelOrderAction } from "../../_actions/checkout-actions";
import { checkReturnEligibility } from "../../../modules/returns/eligibility";
import { getReturnRequestForOrder } from "../../../modules/returns/returns";
import { ReturnRequestForm } from "./ReturnRequestForm";
import { RetryPaymentButton } from "./RetryPaymentButton";
import { AnalyticsTracker } from "../../../components/AnalyticsTracker";

export const metadata: Metadata = { title: "جزئیات سفارش", robots: { index: false } };

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pointsEarned?: string; newBadges?: string; payment?: string }>;
}

const STATUS_LABEL_FA: Record<string, string> = {
  pending_payment: "در انتظار پرداخت",
  paid: "پرداخت‌شده — در حال آماده‌سازی",
  payment_failed: "پرداخت ناموفق",
  fulfilled: "ارسال‌شده",
  cancelled: "لغوشده",
  returned: "مرجوع‌شده",
};

const STATUS_TONE: Record<string, string> = {
  pending_payment: "bg-accent/15 text-accent",
  paid: "bg-success/12 text-success",
  payment_failed: "bg-danger/10 text-danger",
  fulfilled: "bg-success/12 text-success",
  cancelled: "bg-surface-sunken text-muted",
  returned: "bg-surface-sunken text-muted",
};

const RETURN_STATUS_LABEL_FA: Record<string, string> = {
  requested: "درخواست شما در حال بررسی است.",
  approved: "درخواست شما تأیید شد.",
  rejected: "درخواست شما رد شد.",
  completed: "این سفارش مرجوع و مبلغ آن بازگردانده شد.",
};

export default async function OrderPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { pointsEarned, newBadges, payment } = await searchParams;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const customer = await getCurrentCustomer();
  if (!customer) redirect("/checkout");

  const [order] = await db.select().from(orders).where(eq(orders.id, id));
  if (!order || order.customerId !== customer.id) notFound();

  const lines = await db.select().from(orderLines).where(eq(orderLines.orderId, id));
  const paymentAttempts = await db.select().from(payments).where(eq(payments.orderId, id)).orderBy(desc(payments.requestedAt));
  const latestPayment = paymentAttempts[0];
  const [shippingMethod] = order.shippingMethod
    ? await db.select({ titleFa: shippingMethods.titleFa, isFreight: shippingMethods.isFreight })
      .from(shippingMethods).where(eq(shippingMethods.code, order.shippingMethod)).limit(1)
    : [];
  const shippingTitle = shippingMethod?.titleFa || order.shippingMethod || "روش ارسال ثبت نشده";
  const isFreight = shippingMethod?.isFreight ?? order.shippingMethod === "freight";

  const returnRequest = await getReturnRequestForOrder(order.id);
  const returnEligibility = checkReturnEligibility(order, returnRequest?.resolvedAt == null && returnRequest !== null);

  const unlockedBadges = (newBadges ?? "")
    .split(",")
    .filter(Boolean)
    .map((code) => badgeDefinition(code))
    .filter((b): b is NonNullable<typeof b> => b !== undefined);

  return (
    <div className="mx-auto max-w-2xl">
      {order.paidAt && (
        <AnalyticsTracker
          type="purchase"
          transactionId={order.id}
          orderNumber={order.orderNumber}
          valueRial={order.totalRial}
          shippingRial={order.shippingFeeRial}
          items={lines.map((line) => ({
            item_id: line.varietyId,
            item_name: `برنج ایرانی ${line.packSizeG / 1000}kg`,
            item_category: "برنج ایرانی",
            item_variant: `${line.packSizeG}g`,
            price: line.unitPriceRial,
            quantity: line.packs,
          }))}
        />
      )}
      {(payment === "start_failed" || payment === "verification_failed")
        && (order.status === "pending_payment" || order.status === "payment_failed") && (
        <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-stone-800">
          <p className="font-bold">{payment === "start_failed" ? "اتصال به درگاه پرداخت برقرار نشد" : "تأیید پرداخت کامل نشد"}</p>
          <p className="mt-2 text-sm leading-relaxed">
            سفارش شما ذخیره شده است. می‌توانید تا پایان زمان رزرو، از دکمهٔ تلاش مجدد استفاده کنید.
            اگر مبلغی از حسابتان کم شده، پیش از پرداخت دوباره با پشتیبانی تماس بگیرید.
          </p>
        </div>
      )}
      {latestPayment?.provider === "card_to_card" && order.status === "pending_payment" && (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-stone-800">
          <div className="flex items-center gap-2 font-bold text-amber-950 text-base mb-1">
            <span>⏳</span>
            <span>فیش واریزی کارت‌به‌کارت دریافت شد و در انتظار تأیید حسابداری است</span>
          </div>
          <p className="text-xs text-stone-600 leading-relaxed mb-3">
            سفارش شما با موفقیت ثبت شده و اطلاعات پرداخت کارت‌به‌کارت جهت بررسی ارسال گردید. پس از تأیید حسابداری، پیامک تأیید پرداخت ارسال و سفارش جهت بسته‌بندی و تحویل پردازش می‌شود.
          </p>
          <div className="rounded-lg bg-surface/90 p-3 text-xs border border-amber-200/80 space-y-1">
            {latestPayment.bankAccountSnapshot && (
              <div className="mb-3 border-b border-amber-200 pb-3">
                <p className="font-semibold">حساب مقصد ثبت‌شده برای این واریز</p>
                <p>{latestPayment.bankAccountSnapshot.bankName} — {latestPayment.bankAccountSnapshot.accountHolder}</p>
                <p className="font-mono ltr-run">{latestPayment.bankAccountSnapshot.cardNumber}</p>
                {latestPayment.bankAccountSnapshot.iban && <p className="font-mono ltr-run">{latestPayment.bankAccountSnapshot.iban}</p>}
              </div>
            )}
            {latestPayment.receiptTrackingCode && (
              <div>
                <span className="text-muted">شماره پیگیری فیش: </span>
                <strong className="font-mono ltr-run">{latestPayment.receiptTrackingCode}</strong>
              </div>
            )}
            {latestPayment.cardLastFour && (
              <div>
                <span className="text-muted">۴ رقم آخر کارت: </span>
                <strong className="font-mono ltr-run">{latestPayment.cardLastFour}</strong>
              </div>
            )}
            {latestPayment.receiptNote && (
              <div>
                <span className="text-muted">یادداشت واریز: </span>
                <span>{latestPayment.receiptNote}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {order.paidAt && (pointsEarned || unlockedBadges.length > 0) && (
        <div className="mb-6 rounded-lg border-2 border-accent bg-accent/10 p-5 text-center">
          <p className="text-lg font-bold">🎉 سفارش شما با موفقیت پرداخت شد!</p>
          {pointsEarned && Number(pointsEarned) > 0 && (
            <p className="mt-2 tabular">
              <strong>{toPersianDigits(pointsEarned)}</strong> امتیاز از دست به حساب شما اضافه شد.
            </p>
          )}
          {unlockedBadges.length > 0 && (
            <div className="mt-4">
              <p className="mb-2 text-sm font-semibold">نشان‌های تازه در پروفایل برنج شما:</p>
              <div className="flex flex-wrap justify-center gap-3">
                {unlockedBadges.map((badge) => (
                  <div key={badge.code} className="rounded-lg border border-accent bg-surface px-4 py-3 text-center">
                    <div className="text-2xl">{badge.icon}</div>
                    <div className="mt-1 text-sm font-semibold">{badge.labelFa}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <a href="/account" className="mt-4 inline-block text-sm text-brand hover:underline">
            مشاهده پروفایل من ←
          </a>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">سفارش</p>
          <h1 className="ltr-run text-2xl font-bold">{order.orderNumber}</h1>
        </div>
        <div className="flex items-center gap-2">
          {order.paidAt && (
            <a
              href={`/orders/${order.id}/invoice`}
              className="btn-press flex items-center gap-1.5 rounded-full border border-brand/50 bg-brand/10 px-3.5 py-1 text-xs font-bold text-brand-strong transition hover:bg-brand hover:text-white"
            >
              <span>🧾</span>
              <span>مشاهده و چاپ فاکتور</span>
            </a>
          )}
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_TONE[order.status] ?? ""}`}>
            {order.status === "fulfilled" && order.fulfilledAt ? "تحویل‌شده" : STATUS_LABEL_FA[order.status] ?? order.status}
          </span>
        </div>
      </div>

      {order.paidAt && (
        <div className="mb-6 rounded-2xl border border-brand/30 bg-brand/5 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="font-bold text-ink text-sm sm:text-base flex items-center gap-1.5">
              <span>🧾</span>
              <span>فاکتور فروش غیر رسمی سفارش</span>
            </h3>
            <p className="text-xs text-muted">
              فاکتور حاوی جزئیات خرید، مشخصات فروشنده و خریدار و کد QR اصالت محصول صادر شده است.
            </p>
          </div>
          <a
            href={`/orders/${order.id}/invoice`}
            className="btn-press inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs transition hover:bg-brand-strong"
          >
            <span>🖨️</span>
            <span>مشاهده و چاپ فاکتور</span>
          </a>
        </div>
      )}

      <section className="mb-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">اقلام</h2>
        <ul className="divide-y divide-line">
          {lines.map((line) => (
            <li key={line.id} className="flex items-center justify-between py-2 text-sm">
              <span>
                <Weight valueG={line.packSizeG} /> × {toPersianDigits(String(line.packs))}
              </span>
              <Price amountRial={line.lineTotalRial} />
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">جمع کالاها</dt>
            <dd>
              <Price amountRial={order.subtotalRial} />
            </dd>
          </div>
          {order.discountRial > 0 && (
            <div className="flex justify-between text-success">
              <dt>تخفیف سفارش</dt>
              <dd>
                −<Price amountRial={order.discountRial} />
              </dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-muted">هزینه ارسال</dt>
            <dd>{isFreight ? "پس‌کرایه — پرداخت در مقصد" : order.shippingFeeRial === 0 ? "رایگان" : <Price amountRial={order.shippingFeeRial} />}</dd>
          </div>
          <div className="flex justify-between font-semibold">
            <dt>مبلغ پرداختی</dt>
            <dd>
              <Price amountRial={order.totalRial} />
            </dd>
          </div>
        </dl>
      </section>

      <section className="mb-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="mb-3 font-semibold">آدرس ارسال</h2>
        <p className="text-sm">
          {order.shipRecipientName} — {order.shipProvince}، {order.shipCity}
          <br />
          <span className="text-muted">{order.shipLine1}</span>
        </p>
      </section>

      {order.shippingTrackingCode && (
        <section className="mb-6 rounded-xl border border-brand/40 bg-brand/5 p-5">
          <div className="flex items-center gap-2 font-bold text-brand-strong text-base mb-2">
            <span>📦</span>
            <span>اطلاعات رهگیری مرسوله پستی / بارنامه</span>
          </div>
          <div className="space-y-1.5 text-sm text-ink">
            <div>
              <span className="text-muted">روش ارسال: </span>
              <strong>
                {shippingTitle}
              </strong>
            </div>
            <div>
              <span className="text-muted">کد رهگیری: </span>
              <strong className="font-mono ltr-run text-base font-bold text-brand">{order.shippingTrackingCode}</strong>
            </div>
            {order.shippingMethod !== "in_person" && (
              <p className="pt-1 text-xs text-muted">
                می‌توانید با استفاده از کد رهگیری فوق، وضعیت بسته خود را در سامانه پیگیری رهگیری نمایید.
              </p>
            )}
          </div>
        </section>
      )}

      {(order.status === "payment_failed" || (order.status === "pending_payment" && order.paymentMethod !== "card_to_card")) && (
        <RetryPaymentButton orderId={order.id} amountRial={order.totalRial} />
      )}

      {(order.status === "pending_payment" || order.status === "payment_failed") && (
        <form action={cancelOrderAction}>
          <input type="hidden" name="orderId" value={order.id} />
          <button type="submit" className="w-full rounded-md border border-danger px-4 py-2 text-sm text-danger">
            لغو سفارش
          </button>
        </form>
      )}

      {returnRequest ? (
        <div className="mb-4 rounded-lg border border-line bg-surface-sunken p-4 text-sm">
          <p className="font-medium">{RETURN_STATUS_LABEL_FA[returnRequest.status] ?? returnRequest.status}</p>
          {returnRequest.resolutionNote && <p className="mt-1 text-muted">{returnRequest.resolutionNote}</p>}
        </div>
      ) : (
        returnEligibility.eligible && (
          <div className="mb-4">
            <ReturnRequestForm orderId={order.id} />
          </div>
        )
      )}

      {latestPayment?.status === "failed" && latestPayment.failureReason && (
        <p className="mt-3 text-sm text-danger">
          {latestPayment.failureReason.startsWith("gateway_request_failed:")
            ? "شروع پرداخت در درگاه انجام نشد. لطفاً کمی بعد دوباره تلاش کنید."
            : "این تلاش پرداخت تأیید نشده است. برای پیگیری با پشتیبانی تماس بگیرید."}
        </p>
      )}

      {order.paidAt && <p className="mt-4 text-xs text-muted">پرداخت‌شده در {formatJalali(order.paidAt)}</p>}
      {order.shippedAt && <p className="mt-2 text-xs text-muted">ارسال‌شده در {formatJalali(order.shippedAt)}</p>}
      {order.status === "fulfilled" && !order.fulfilledAt && (
        <p className="mt-2 text-xs text-muted">سفارش در مسیر تحویل است؛ ضمانت ۱۰ روزه از زمان تأیید دریافت شما آغاز می‌شود.</p>
      )}
      {order.fulfilledAt && <p className="mt-2 text-xs text-muted">تحویل تأییدشده در {formatJalali(order.fulfilledAt)}؛ آغاز ضمانت ۱۰ روزه پخت</p>}
    </div>
  );
}
