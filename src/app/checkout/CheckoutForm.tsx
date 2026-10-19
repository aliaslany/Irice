"use client";

/**
 * Address selection, shipping vs in-person pickup selection, coupon code redemption, points redemption, and final submit.
 */
import { useEffect, useState, useTransition } from "react";
import { Price } from "../../components/primitives";
import { placeOrderAction } from "../_actions/checkout-actions";
import { previewShippingAction, type ShippingPreview } from "../_actions/checkout-actions";
import { SHIPPING_METHODS, type ShippingMethodCode } from "../../modules/shipping/zones";
import { ShippingMethodLogo } from "../../components/ShippingMethodLogos";
import type { PickupLocation } from "../../db/schema/index";

export interface CheckoutAddress {
  id: string;
  recipientName: string;
  province: string;
  city: string;
  line1: string;
}

interface AppliedCoupon {
  code: string;
  discountRial: number;
  message: string;
}

export function CheckoutForm({
  cartId,
  addresses,
  defaultAddressId,
  maxPoints,
  maxDiscountRial,
  subtotalRial,
  totalWeightG,
  initialShipping,
  pickupLocations = [],
}: {
  cartId: string;
  addresses: CheckoutAddress[];
  defaultAddressId: string | undefined;
  maxPoints: number;
  maxDiscountRial: number;
  subtotalRial: number;
  totalWeightG: number;
  initialShipping: ShippingPreview | null;
  pickupLocations?: PickupLocation[];
}) {
  const [addressId, setAddressId] = useState(defaultAddressId ?? "");
  const [deliveryMethod, setDeliveryMethod] = useState<"shipping" | "pickup">("shipping");
  const [selectedPickupLocationId, setSelectedPickupLocationId] = useState<string>(
    pickupLocations[0]?.id ?? ""
  );
  const [shippingMethod, setShippingMethod] = useState<ShippingMethodCode>("post");
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [shipping, setShipping] = useState(initialShipping);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    if (!addressId && defaultAddressId) {
      selectAddressAndMethod(defaultAddressId, shippingMethod);
    }
  }, [defaultAddressId]);

  function selectAddressAndMethod(addrId: string, method: ShippingMethodCode) {
    setAddressId(addrId);
    setShippingMethod(method);
    startTransition(async () => {
      const preview = await previewShippingAction(addrId, totalWeightG, subtotalRial, method);
      setShipping(preview);
    });
  }

  function handleMethodChange(method: ShippingMethodCode) {
    setShippingMethod(method);
    if (addressId) {
      selectAddressAndMethod(addressId, method);
    }
  }

  async function handleApplyCoupon() {
    const cleanCode = couponInput.trim();
    if (!cleanCode) return;
    setCouponLoading(true);
    setCouponError(null);

    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleanCode, subtotalRial }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCouponError(data.message || "کد تخفیف نامعتبر است.");
        setAppliedCoupon(null);
      } else {
        setAppliedCoupon({
          code: data.code,
          discountRial: data.discountRial,
          message: data.message,
        });
        setCouponError(null);
      }
    } catch (e) {
      setCouponError("خطا در برقراری ارتباط با سرور جهت بررسی کد تخفیف.");
    } finally {
      setCouponLoading(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  }

  const isPickup = deliveryMethod === "pickup";
  const shippingFee = isPickup ? 0 : shipping?.isFree ? 0 : (shipping?.feeRial ?? 0);
  const pointsDiscount = redeemPoints ? maxDiscountRial : 0;
  const couponDiscount = appliedCoupon ? appliedCoupon.discountRial : 0;
  const totalRial = Math.max(0, subtotalRial - pointsDiscount - couponDiscount + shippingFee);

  async function handleSubmit(formData: FormData) {
    setError(null);
    const result = await placeOrderAction(formData);
    if (result && !result.ok) setError(result.error ?? "خطایی رخ داد.");
  }

  return (
    <>
      {/* 1. Address Selection */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink">۱. نشانی و مشخصات گیرنده</h2>
        {addresses.length === 0 ? (
          <p className="text-sm text-muted">لطفاً ابتدا یک نشانی ثبت کنید.</p>
        ) : (
          <div className="space-y-2.5">
            {addresses.map((address) => (
              <label
                key={address.id}
                className={`btn-press flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-all ${
                  addressId === address.id
                    ? "border-brand bg-brand/5 ring-1 ring-brand"
                    : "border-line/70 bg-surface hover:border-brand/50"
                }`}
              >
                <input
                  type="radio"
                  name="addressIdPreview"
                  checked={addressId === address.id}
                  onChange={() => selectAddressAndMethod(address.id, shippingMethod)}
                  className="mt-1"
                />
                <span className="text-sm">
                  <strong className="text-ink">{address.recipientName}</strong> — {address.province}، {address.city}
                  <br />
                  <span className="text-muted text-xs sm:text-sm mt-0.5 block">{address.line1}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      {/* 2. Delivery Method (Shipping vs In-Person Pickup) */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
          <h2 className="text-base font-bold text-ink">۲. انتخاب نحوه تحویل سفارش</h2>
          <span className="text-xs text-muted">ارسال سراسری یا تحویل حضوری در مراکز از دست</span>
        </div>

        {/* Delivery Method Tabs */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDeliveryMethod("shipping")}
            className={`btn-press rounded-xl border p-3.5 text-center text-xs sm:text-sm font-bold transition-all ${
              deliveryMethod === "shipping"
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-line/80 bg-surface text-ink hover:border-brand/50"
            }`}
          >
            🚚 ارسال با پست / پیک / باربری
          </button>
          <button
            type="button"
            onClick={() => setDeliveryMethod("pickup")}
            className={`btn-press rounded-xl border p-3.5 text-center text-xs sm:text-sm font-bold transition-all ${
              deliveryMethod === "pickup"
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-line/80 bg-surface text-ink hover:border-brand/50"
            }`}
          >
            🏢 تحویل حضوری در انبار (کرایه ۰ تومان)
          </button>
        </div>

        {deliveryMethod === "shipping" ? (
          <div className="space-y-3">
            {Object.values(SHIPPING_METHODS).map((method) => {
              const isSelected = shippingMethod === method.code;
              return (
                <label
                  key={method.code}
                  className={`btn-press flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
                    isSelected
                      ? "border-brand bg-brand/5 ring-1 ring-brand"
                      : "border-line/70 bg-surface hover:border-brand/40"
                  }`}
                >
                  <input
                    type="radio"
                    name="shippingMethodSelection"
                    value={method.code}
                    checked={isSelected}
                    onChange={() => handleMethodChange(method.code)}
                    className="mt-2 text-brand"
                  />
                  <ShippingMethodLogo method={method.code} className="h-10 w-10 shrink-0" />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-ink">{method.titleFa}</span>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-surface-sunken px-2.5 py-0.5 text-[11px] font-medium text-muted">
                          {method.estimatedDays}
                        </span>
                        <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold text-brand">
                          {method.badgeFa}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-muted leading-relaxed">
                      {method.subtitleFa}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-stone-600 mb-2">
              با انتخاب تحویل حضوری، هیچ هزینه‌ای برای ارسال پرداخت نخواهید کرد و می‌توانید سفارش را مستقیماً از مرکز انتخاب‌شده تحویل بگیرید:
            </p>
            {pickupLocations.length === 0 ? (
              <p className="text-xs text-muted p-4 bg-surface-sunken rounded-xl text-center">
                در حال حاضر مرکز فعالی برای تحویل حضوری ثبت نشده است. لطفاً گزینه ارسال پستی را انتخاب فرمایید.
              </p>
            ) : (
              pickupLocations.map((loc) => {
                const isSelected = selectedPickupLocationId === loc.id;
                return (
                  <label
                    key={loc.id}
                    className={`btn-press flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
                      isSelected
                        ? "border-brand bg-brand/5 ring-1 ring-brand"
                        : "border-line/70 bg-surface hover:border-brand/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="pickupLocationSelection"
                      value={loc.id}
                      checked={isSelected}
                      onChange={() => setSelectedPickupLocationId(loc.id)}
                      className="mt-2 text-brand"
                    />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-sm text-ink">🏢 {loc.titleFa}</span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          تحویل رایگان
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-stone-700 leading-relaxed">
                        📍 {loc.province}، {loc.city} — {loc.addressFa}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-muted">
                        <span>⏰ ساعات کاری: {loc.operatingHoursFa}</span>
                        <span>📞 تماس: {loc.phone}</span>
                        {loc.mapUrl && (
                          <a
                            href={loc.mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-brand hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            مشاهده روی نقشه ↗
                          </a>
                        )}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* 3. Coupon Discount Code */}
      <section className="rounded-2xl border border-line/70 bg-surface p-5 sm:p-6 shadow-[var(--shadow-card)]">
        <h2 className="mb-3 text-base font-bold text-ink">۳. کد تخفیف</h2>
        {appliedCoupon ? (
          <div className="flex items-center justify-between rounded-xl border border-emerald-300 bg-emerald-50/80 p-3.5 text-xs sm:text-sm text-emerald-900">
            <div className="flex items-center gap-2">
              <span className="text-base">🎉</span>
              <div>
                <strong>کد تخفیف {appliedCoupon.code} فعال است:</strong>{" "}
                <Price amountRial={appliedCoupon.discountRial} className="font-bold text-emerald-800" /> تخفیف اعمال شد.
              </div>
            </div>
            <button
              type="button"
              onClick={handleRemoveCoupon}
              className="text-xs text-red-600 hover:text-red-800 font-bold underline"
            >
              حذف کد
            </button>
          </div>
        ) : (
          <div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="کد تخفیف (مثال: AZDAST-VIP)"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                className="flex-1 rounded-xl border border-line bg-surface-sunken/60 px-4 py-2.5 text-sm uppercase tracking-wider focus:bg-surface focus:border-brand focus:outline-none"
                dir="ltr"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                disabled={couponLoading || !couponInput.trim()}
                className="btn-press rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-strong disabled:opacity-50"
              >
                {couponLoading ? "در حال بررسی…" : "اعمال کد"}
              </button>
            </div>
            {couponError && <p className="mt-2 text-xs font-medium text-danger">{couponError}</p>}
          </div>
        )}
      </section>

      {/* 4. Loyalty Points Redemption */}
      {maxPoints > 0 && (
        <section className="rounded-2xl border border-accent/40 bg-accent/5 p-5">
          <label className="btn-press flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={redeemPoints}
              onChange={(e) => setRedeemPoints(e.target.checked)}
              className="mt-1"
            />
            <span className="text-sm">
              🏅 استفاده از امتیاز از دست شما: تا <strong className="tabular">{maxPoints.toLocaleString("fa-IR")}</strong>{" "}
              امتیاز، معادل <Price amountRial={maxDiscountRial} className="font-semibold text-accent" /> تخفیف.
            </span>
          </label>
        </section>
      )}

      {/* 5. Order Summary & Payment Button */}
      <aside className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink border-b border-line/60 pb-3">مجموع و پرداخت نهایی</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">جمع کالاها</dt>
            <dd>
              <Price amountRial={subtotalRial} />
            </dd>
          </div>

          {appliedCoupon && (
            <div className="flex justify-between text-success">
              <dt>تخفیف کد ({appliedCoupon.code})</dt>
              <dd>
                −<Price amountRial={appliedCoupon.discountRial} />
              </dd>
            </div>
          )}

          {redeemPoints && maxDiscountRial > 0 && (
            <div className="flex justify-between text-success">
              <dt>تخفیف امتیاز وفاداری</dt>
              <dd>
                −<Price amountRial={maxDiscountRial} />
              </dd>
            </div>
          )}

          <div className="flex justify-between">
            <dt className="text-muted">
              {isPickup ? "روش تحویل: حضوری در انبار" : `شیوه تحویل (${SHIPPING_METHODS[shippingMethod].badgeFa})`}
            </dt>
            <dd>
              {isPickup ? (
                <span className="text-success font-semibold">رایگان (تحویل حضوری)</span>
              ) : !addressId ? (
                <span className="text-muted">پس از انتخاب آدرس</span>
              ) : shipping?.isFreight ? (
                <span className="font-semibold text-accent">پس‌کرایه (پایانه باربری)</span>
              ) : shipping?.isFree ? (
                <span className="text-success font-semibold">رایگان</span>
              ) : shipping ? (
                <Price amountRial={shipping.feeRial} />
              ) : (
                <span className="text-muted">…</span>
              )}
            </dd>
          </div>

          <div className="flex justify-between border-t border-line pt-2 font-semibold text-base">
            <dt>مبلغ نهایی قابل پرداخت</dt>
            <dd className="text-brand-strong">
              <Price amountRial={totalRial} />
            </dd>
          </div>
        </dl>

        <form action={handleSubmit} className="mt-5">
          <input type="hidden" name="cartId" value={cartId} />
          <input type="hidden" name="addressId" value={addressId} />
          <input type="hidden" name="deliveryMethod" value={deliveryMethod} />
          <input type="hidden" name="pickupLocationId" value={isPickup ? selectedPickupLocationId : ""} />
          <input type="hidden" name="shippingMethod" value={shippingMethod} />
          <input type="hidden" name="couponCode" value={appliedCoupon?.code ?? ""} />
          <input type="hidden" name="pointsToRedeem" value={redeemPoints ? maxPoints : 0} />
          <button
            type="submit"
            disabled={!addressId || (isPickup && !selectedPickupLocationId) || isPending}
            className="btn-press flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3.5 font-bold text-white shadow-xs transition hover:bg-brand-strong active:bg-brand-strong disabled:opacity-50"
          >
            {isPending ? (
              <span>در حال انتقال به درگاه…</span>
            ) : (
              <>
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span>پرداخت و ثبت سفارش</span>
              </>
            )}
          </button>
        </form>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </aside>
    </>
  );
}
