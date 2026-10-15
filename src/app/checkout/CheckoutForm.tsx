"use client";

/**
 * Address selection, 5 delivery methods, points redemption, and final submit.
 */
import { useEffect, useState, useTransition } from "react";
import { Price } from "../../components/primitives";
import { placeOrderAction } from "../_actions/checkout-actions";
import { previewShippingAction, type ShippingPreview } from "../_actions/checkout-actions";
import { SHIPPING_METHODS, type ShippingMethodCode } from "../../modules/shipping/zones";
import { ShippingMethodLogo } from "../../components/ShippingMethodLogos";

export interface CheckoutAddress {
  id: string;
  recipientName: string;
  province: string;
  city: string;
  line1: string;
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
}: {
  cartId: string;
  addresses: CheckoutAddress[];
  defaultAddressId: string | undefined;
  maxPoints: number;
  maxDiscountRial: number;
  subtotalRial: number;
  totalWeightG: number;
  initialShipping: ShippingPreview | null;
}) {
  const [addressId, setAddressId] = useState(defaultAddressId ?? "");
  const [shippingMethod, setShippingMethod] = useState<ShippingMethodCode>("post");
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [shipping, setShipping] = useState(initialShipping);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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

  const shippingFee = shipping?.isFree ? 0 : (shipping?.feeRial ?? 0);
  const totalRial = subtotalRial - (redeemPoints ? maxDiscountRial : 0) + shippingFee;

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

      {/* 2. Shipping Methods Selection */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3">
          <h2 className="text-base font-bold text-ink">۲. انتخاب شیوه تحویل و ارسال</h2>
          <span className="text-xs text-muted">متناسب با وزن و مقصد</span>
        </div>

        <div className="space-y-3">
          {(Object.values(SHIPPING_METHODS)).map((method) => {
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
      </section>

      {/* 3. Loyalty Points Redemption */}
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

      {/* 4. Order Summary & Payment Button */}
      <aside className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink border-b border-line/60 pb-3">مجموع و پرداخت نهایی</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">جمع کالاها</dt>
            <dd>
              <Price amountRial={subtotalRial} />
            </dd>
          </div>
          {redeemPoints && maxDiscountRial > 0 && (
            <div className="flex justify-between text-success">
              <dt>تخفیف وفاداری</dt>
              <dd>
                −<Price amountRial={maxDiscountRial} />
              </dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-muted">
              شیوه تحویل ({SHIPPING_METHODS[shippingMethod].badgeFa})
            </dt>
            <dd>
              {!addressId ? (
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
              <Price amountRial={Math.max(0, totalRial)} />
            </dd>
          </div>
        </dl>

        <form action={handleSubmit} className="mt-5">
          <input type="hidden" name="cartId" value={cartId} />
          <input type="hidden" name="addressId" value={addressId} />
          <input type="hidden" name="shippingMethod" value={shippingMethod} />
          <input type="hidden" name="pointsToRedeem" value={redeemPoints ? maxPoints : 0} />
          <button
            type="submit"
            disabled={!addressId || isPending}
            className="btn-press flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3.5 font-bold text-white shadow-xs transition hover:bg-brand-strong active:bg-brand-strong disabled:opacity-50"
          >
            {isPending ? (
              <span>در حال انتقال به درگاه…</span>
            ) : (
              <>
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                <span>پرداخت امن و ثبت سفارش</span>
              </>
            )}
          </button>
        </form>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      </aside>
    </>
  );
}
