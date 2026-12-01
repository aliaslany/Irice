"use client";

/**
 * Address selection, shipping vs in-person pickup selection, coupon code redemption, points redemption, payment method (online vs card-to-card offline), and final submit.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { Price, Weight } from "../../components/primitives";
import { placeOrderAction, previewShippingAction, previewCheckoutItemsAction, type CheckoutItemsPreview, type ShippingPreview } from "../_actions/checkout-actions";
import type { ShippingMethodCode } from "../../modules/shipping/zones";
import { ShippingMethodLogo } from "../../components/ShippingMethodLogos";
import type { PickupLocation } from "../../db/schema/index";
import type { PublicBankAccount } from "../../modules/payments/bank-accounts";
import type { StorePaymentSettingsSummary } from "../../modules/settings/store-settings";
import { SUPPORT_CONTACTS } from "../../modules/support/contacts";
import { toLatinDigits } from "../../globals/digits";
import { trackAddPaymentInfo, trackBeginCheckout } from "../../modules/analytics/gtag";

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

/** The same server-selected recipient is shown before and during receipt entry. */
export function BankAccountDetails({ account }: { account: PublicBankAccount }) {
  return <section aria-label="مشخصات حساب واریز" className="mt-3 space-y-3 text-xs">
    <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <div className="rounded-lg border border-amber-200/80 bg-surface/90 p-3">
        <dt className="mb-1 text-muted">شماره کارت ({account.bankName})</dt>
        <dd dir="ltr" className="font-mono text-sm font-bold tracking-wider">{account.cardNumber.replace(/(\d{4})(?=\d)/g, "$1 ")}</dd>
      </div>
      {account.iban && <div className="rounded-lg border border-amber-200/80 bg-surface/90 p-3">
        <dt className="mb-1 text-muted">شماره شبا</dt>
        <dd dir="ltr" className="break-all font-mono font-bold">{account.iban}</dd>
      </div>}
      <div className="rounded-lg border border-amber-200/80 bg-surface/90 p-3">
        <dt className="mb-1 text-muted">به نام</dt>
        <dd className="font-bold">{account.accountHolder}</dd>
      </div>
      <div className="rounded-lg border border-amber-200/80 bg-surface/90 p-3">
        <dt className="mb-1 text-muted">شماره تماس هماهنگی و پشتیبانی</dt>
        <dd className="font-semibold text-brand">{SUPPORT_CONTACTS.phonePrimaryFa} — {SUPPORT_CONTACTS.phoneSecondaryFa}</dd>
      </div>
    </dl>
    {account.instructions && <p className="whitespace-pre-wrap leading-relaxed">{account.instructions}</p>}
  </section>;
}

export function CheckoutForm({
  cartId,
  addresses,
  defaultAddressId,
  pickupLocations = [],
  availableShippingMethods,
  bankAccount = null,
  digipayAvailable = false,
  digipayInstallmentsAvailable = false,
  paymentSettings,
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
  availableShippingMethods?: Array<{
    code: string;
    titleFa: string;
    subtitleFa: string;
    badgeFa: string;
    estimatedDays: string;
    isFreight?: boolean;
    isActive?: boolean;
  }>;
  bankAccount?: PublicBankAccount | null;
  digipayAvailable?: boolean;
  digipayInstallmentsAvailable?: boolean;
  paymentSettings?: StorePaymentSettingsSummary;
}) {
  const isOnlineActive = paymentSettings ? paymentSettings.online.enabled : true;
  const isCardToCardActive = (paymentSettings ? paymentSettings.cardToCard.enabled : true) && bankAccount !== null;
  const effectiveDigipayAvailable = digipayAvailable || Boolean(paymentSettings?.installments.isConfigured);
  const effectiveDigipayInstallments = digipayInstallmentsAvailable || Boolean(paymentSettings?.installments.supportsInstallments);
  const isDigipayActive = (paymentSettings ? paymentSettings.installments.enabled : true) && effectiveDigipayAvailable;

  const activeMethods = (availableShippingMethods ?? []).filter((m) => m.isActive !== false);
  const methodsToDisplay = activeMethods.filter((m) => m.code !== "in_person");
  const activePickupLocations = pickupLocations.filter((location) => location.isActive && !location.deletedAt);
  const pickupAvailable = activeMethods.some((m) => m.code === "in_person") && activePickupLocations.length > 0;
  const methodCodes = methodsToDisplay.map((m) => m.code).join(",");

  const [addressId, setAddressId] = useState(defaultAddressId ?? "");
  const [deliveryMethod, setDeliveryMethod] = useState<"shipping" | "pickup">(
    methodsToDisplay.length === 0 && pickupAvailable ? "pickup" : "shipping",
  );
  const [selectedPickupLocationId, setSelectedPickupLocationId] = useState<string>(
    activePickupLocations[0]?.id ?? ""
  );
  const [shippingMethod, setShippingMethod] = useState<string>(methodsToDisplay[0]?.code ?? "");
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [shippingResult, setShipping] = useState<ShippingPreview | null>(null);
  const [shippingForKey, setShippingForKey] = useState("");
  const [itemsPreview, setItemsPreview] = useState<{ key: string; quote: CheckoutItemsPreview } | null>(null);
  const [itemsError, setItemsError] = useState<string | null>(null);
  const [shippingError, setShippingError] = useState<string | null>(null);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isNavigatingToGateway, setIsNavigatingToGateway] = useState(false);

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const couponRequest = useRef(0);
  const trackedBeginCheckoutForCart = useRef<string | null>(null);

  const isPickup = deliveryMethod === "pickup";
  const itemsKey = `${cartId}:${deliveryMethod}:${isPickup ? selectedPickupLocationId : ""}`;
  const itemsQuote = itemsPreview?.key === itemsKey ? itemsPreview.quote : null;
  const subtotalRial = itemsQuote?.subtotalRial ?? 0;
  const totalWeightG = itemsQuote?.totalWeightG ?? 0;
  const maxPoints = itemsQuote?.maxPoints ?? 0;
  const maxDiscountRial = itemsQuote?.maxDiscountRial ?? 0;
  const shippingKey = `${itemsKey}:${addressId}:${shippingMethod}:${subtotalRial}:${totalWeightG}`;
  const shipping = shippingForKey === shippingKey ? shippingResult : null;

  useEffect(() => {
    if (!itemsQuote || trackedBeginCheckoutForCart.current === cartId) return;
    trackedBeginCheckoutForCart.current = cartId;
    trackBeginCheckout(
      itemsQuote.lines.map((line) => ({
        item_id: line.lotCode,
        item_name: line.varietyNameFa,
        item_category: "برنج ایرانی",
        item_variant: `${line.packSizeG}g`,
        price: line.unitPriceRial,
        quantity: line.packs,
      })),
      subtotalRial,
      appliedCoupon?.code,
    );
  }, [cartId, itemsQuote, subtotalRial, appliedCoupon?.code]);

  // Payment method and offline card-to-card state
  const initialPaymentMethod: "online" | "digipay" | "card_to_card" = isOnlineActive
    ? "online"
    : isCardToCardActive
    ? "card_to_card"
    : isDigipayActive
    ? "digipay"
    : "online";

  const [paymentMethod, setPaymentMethod] = useState<"online" | "digipay" | "card_to_card">(initialPaymentMethod);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptTrackingCode, setReceiptTrackingCode] = useState("");
  const [receiptImageUrl, setReceiptImageUrl] = useState("");
  const [receiptNote, setReceiptNote] = useState("");
  const [cardLastFour, setCardLastFour] = useState("");
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptUploadError, setReceiptUploadError] = useState<string | null>(null);
  const [modalValidationError, setModalValidationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if ((paymentMethod === "online" && !isOnlineActive) ||
        (paymentMethod === "digipay" && !isDigipayActive) ||
        (paymentMethod === "card_to_card" && !isCardToCardActive)) {
      setPaymentMethod(isOnlineActive ? "online" : isCardToCardActive ? "card_to_card" : isDigipayActive ? "digipay" : "online");
      setIsReceiptModalOpen(false);
    }
  }, [paymentMethod, isDigipayActive, isCardToCardActive, isOnlineActive]);

  useEffect(() => {
    if (!addressId && defaultAddressId) {
      setAddressId(defaultAddressId);
    }
  }, [defaultAddressId]);

  useEffect(() => {
    if (!methodsToDisplay.some((method) => method.code === shippingMethod)) {
      setShippingMethod(methodsToDisplay[0]?.code ?? "");
      setShipping(null);
    }
  }, [methodCodes]);

  useEffect(() => {
    if (deliveryMethod === "pickup" && !pickupAvailable) setDeliveryMethod("shipping");
  }, [pickupAvailable, deliveryMethod]);

  useEffect(() => {
    let cancelled = false;
    setItemsPreview(null);
    setItemsError(null);
    setAppliedCoupon(null);
    setCouponError(null);
    setCouponLoading(false);
    setIsReceiptModalOpen(false);
    couponRequest.current += 1;
    if (isPickup && !selectedPickupLocationId) return;
    void (async () => {
      try {
        const result = await previewCheckoutItemsAction(cartId, isPickup ? selectedPickupLocationId : undefined);
        if (cancelled) return;
        if (result.ok) setItemsPreview({ key: itemsKey, quote: result.quote });
        else setItemsError(result.error);
      } catch {
        if (!cancelled) setItemsError("محاسبه قیمت و موجودی کالاها انجام نشد. دوباره تلاش کنید.");
      }
    })();
    return () => { cancelled = true; };
  }, [itemsKey, quoteRetry]);

  useEffect(() => {
    let cancelled = false;
    setShipping(null);
    setShippingError(null);
    if (deliveryMethod !== "shipping" || !addressId || !shippingMethod || !itemsQuote) return;

    startTransition(async () => {
      try {
        const preview = await previewShippingAction(addressId, totalWeightG, subtotalRial, shippingMethod);
        if (!cancelled) {
          setShipping(preview);
          setShippingForKey(shippingKey);
          if (!preview) setShippingError("ارسال به این نشانی با روش انتخاب‌شده امکان‌پذیر نیست. نشانی یا روش تحویل را تغییر دهید.");
        }
      } catch {
        if (!cancelled) setShippingError("محاسبه هزینه ارسال انجام نشد. لطفاً دوباره تلاش کنید یا روش تحویل را تغییر دهید.");
      }
    });
    return () => { cancelled = true; };
  }, [addressId, shippingMethod, totalWeightG, subtotalRial, deliveryMethod, itemsQuote, shippingKey, quoteRetry]);

  function selectAddressAndMethod(addrId: string, method: string) {
    setAddressId(addrId);
    setShippingMethod(method);
    setShipping(null);
  }

  function handleMethodChange(method: string) {
    selectAddressAndMethod(addressId, method);
  }

  async function handleApplyCoupon() {
    const cleanCode = couponInput.trim();
    if (!cleanCode || !itemsQuote) return;
    const request = ++couponRequest.current;
    setCouponLoading(true);
    setCouponError(null);

    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleanCode, subtotalRial }),
      });
      const data = await res.json();
      if (request !== couponRequest.current) return;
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
    } catch {
      if (request === couponRequest.current) setCouponError("خطا در برقراری ارتباط با سرور جهت بررسی کد تخفیف.");
    } finally {
      if (request === couponRequest.current) setCouponLoading(false);
    }
  }

  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError(null);
  }

  const shippingFee = isPickup ? 0 : shipping?.isFree ? 0 : (shipping?.feeRial ?? 0);
  const pointsDiscount = Math.min(subtotalRial, redeemPoints ? maxDiscountRial : 0);
  const couponDiscount = Math.min(subtotalRial - pointsDiscount, appliedCoupon?.discountRial ?? 0);
  const totalDiscountRial = Math.min(subtotalRial, pointsDiscount + couponDiscount);
  const totalRial = Math.max(0, subtotalRial - totalDiscountRial) + shippingFee;
  const deliveryReady = Boolean(itemsQuote) && Boolean(addressId) && (isPickup
    ? pickupAvailable && activePickupLocations.some((location) => location.id === selectedPickupLocationId)
    : methodsToDisplay.some((method) => method.code === shippingMethod) && shipping !== null && !shippingError);
  const paymentReady = paymentMethod === "online" ? isOnlineActive : (paymentMethod === "digipay" ? isDigipayActive : isCardToCardActive);
  const canSubmit = deliveryReady && paymentReady && !couponLoading && !isPending && !isNavigatingToGateway;

  async function handleSubmit(formData: FormData) {
    if (!canSubmit) return;
    setError(null);
    if (itemsQuote) {
      trackAddPaymentInfo(
        paymentMethod,
        totalRial,
        itemsQuote.lines.map((line) => ({
          item_id: line.lotCode,
          item_name: line.varietyNameFa,
          item_category: "برنج ایرانی",
          item_variant: `${line.packSizeG}g`,
          price: line.unitPriceRial,
          quantity: line.packs,
        })),
        appliedCoupon?.code,
      );
    }
    setIsNavigatingToGateway(true);
    try {
      const result = await placeOrderAction(formData);
      if (result && !result.ok) {
        setError(result.error ?? "خطایی رخ داد.");
        setIsNavigatingToGateway(false);
      }
    } catch (err: unknown) {
      if ((err as { digest?: string })?.digest?.startsWith?.("NEXT_REDIRECT")) {
        return;
      }
      setError(err instanceof Error ? err.message : "خطایی در ثبت سفارش رخ داد.");
      setIsNavigatingToGateway(false);
    }
  }

  async function handleReceiptUpload(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setReceiptUploadError("لطفاً فایل تصویری (JPG, PNG, WebP) با حداکثر حجم ۸ مگابایت انتخاب فرمایید.");
      return;
    }
    setUploadingReceipt(true);
    setReceiptUploadError(null);
    try {
      const res = await fetch("/api/receipts/upload", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "آپلود تصویر فیش انجام نشد.");
      }
      setReceiptImageUrl(data.fileUrl);
    } catch (e) {
      setReceiptUploadError(e instanceof Error ? e.message : "خطا در آپلود تصویر فیش.");
    } finally {
      setUploadingReceipt(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function submitCardToCardOrder() {
    if (!canSubmit || !bankAccount) return;
    if (!receiptTrackingCode.trim()) {
      setModalValidationError("وارد کردن شماره پیگیری یا ارجاع فیش الزامی است.");
      return;
    }
    if (!cardLastFour.trim() || !/^\d{4}$/.test(cardLastFour.trim())) {
      setModalValidationError("لطفاً ۴ رقم آخر کارت واریزکننده را به درستی وارد فرمایید.");
      return;
    }
    setModalValidationError(null);
    setIsReceiptModalOpen(false);

    const formData = new FormData();
    formData.set("cartId", cartId);
    formData.set("addressId", addressId);
    formData.set("deliveryMethod", deliveryMethod);
    formData.set("pickupLocationId", isPickup ? selectedPickupLocationId : "");
    formData.set("shippingMethod", shippingMethod);
    formData.set("couponCode", appliedCoupon?.code ?? "");
    formData.set("pointsToRedeem", String(redeemPoints ? maxPoints : 0));
    formData.set("expectedSubtotalRial", String(subtotalRial));
    formData.set("expectedTotalRial", String(totalRial));
    formData.set("paymentMethod", "card_to_card");
    formData.set("bankAccountId", bankAccount.id);
    formData.set("bankAccountUpdatedAt", bankAccount.updatedAt);
    formData.set("receiptTrackingCode", receiptTrackingCode.trim());
    formData.set("cardLastFour", cardLastFour.trim());
    formData.set("receiptImageUrl", receiptImageUrl.trim());
    formData.set("receiptNote", receiptNote.trim());

    startTransition(async () => {
      await handleSubmit(formData);
    });
  }

  return (
    <>
      {/* 1. Address Selection */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink">۱. نشانی و مشخصات تحویل‌گیرنده</h2>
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
          <span className="text-xs text-muted">روش‌های فعال تحویل سفارش</span>
        </div>

        {/* Delivery Method Tabs */}
        <div className={`mb-5 grid gap-3 ${pickupAvailable ? "grid-cols-2" : "grid-cols-1"}`}>
          <button
            type="button"
            onClick={() => setDeliveryMethod("shipping")}
            disabled={methodsToDisplay.length === 0}
            className={`btn-press rounded-xl border p-3.5 text-center text-xs sm:text-sm font-bold transition-all ${
              deliveryMethod === "shipping"
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-line/80 bg-surface text-ink hover:border-brand/50"
            }`}
          >
            🚚 ارسال به نشانی
          </button>
          {pickupAvailable && <button
            type="button"
            onClick={() => setDeliveryMethod("pickup")}
            className={`btn-press rounded-xl border p-3.5 text-center text-xs sm:text-sm font-bold transition-all ${
              deliveryMethod === "pickup"
                ? "border-brand bg-brand text-white shadow-xs"
                : "border-line/80 bg-surface text-ink hover:border-brand/50"
            }`}
          >
            🏢 تحویل حضوری در انبار (کرایه ۰ تومان)
          </button>}
        </div>

        {deliveryMethod === "shipping" ? (
          <div className="space-y-3">
            {methodsToDisplay.length === 0 && (
              <p className="rounded-xl bg-surface-sunken p-4 text-sm text-muted" role="status">
                در حال حاضر روش فعالی برای ارسال ثبت نشده است.{pickupAvailable ? " لطفاً تحویل حضوری را انتخاب کنید." : " لطفاً با پشتیبانی تماس بگیرید."}
              </p>
            )}
            {methodsToDisplay.map((method) => {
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
                  <ShippingMethodLogo method={method.code as ShippingMethodCode} className="h-10 w-10 shrink-0" />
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
            {activePickupLocations.length === 0 ? (
              <p className="text-xs text-muted p-4 bg-surface-sunken rounded-xl text-center">
                در حال حاضر مرکز فعالی برای تحویل حضوری ثبت نشده است. لطفاً گزینه ارسال پستی را انتخاب فرمایید.
              </p>
            ) : (
              activePickupLocations.map((loc) => {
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
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-muted">
                        <span className="rounded-md bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-semibold text-amber-900">
                          ⏱ {loc.estimatedReadyTimeFa || "تحویل ۲ تا ۴ ساعت کاری پس از ثبت سفارش"}
                        </span>
                        <span>⏰ ساعات کاری: {loc.operatingHoursFa}</span>
                        <span>📞 تماس: {loc.phone}</span>
                        {loc.mapUrl && (
                          <a
                            href={loc.mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-brand hover:underline font-semibold"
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
                disabled={couponLoading || !couponInput.trim() || !itemsQuote}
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

      {/* 5. Payment Method Selection (Online Gateway vs Card-to-Card Offline) */}
      <section className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink border-b border-line/60 pb-3">۵. شیوه پرداخت</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <label
            className={`btn-press flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
              !isOnlineActive
                ? "cursor-not-allowed border-line/70 bg-surface opacity-60"
                : paymentMethod === "online"
                ? "border-brand bg-brand/5 ring-1 ring-brand"
                : "border-line/70 bg-surface hover:border-brand/40"
            }`}
          >
            <input
              type="radio"
              name="paymentMethodOption"
              value="online"
              aria-label="پرداخت آنلاین شاپرک"
              disabled={!isOnlineActive}
              checked={paymentMethod === "online"}
              onChange={() => isOnlineActive && setPaymentMethod("online")}
              className="mt-1 text-brand"
            />
            <div>
              <span className="font-bold text-sm text-ink block">
                {paymentSettings?.online.title || "💳 پرداخت آنلاین شاپرک (درگاه بانکی)"}
              </span>
              <p className="mt-1 text-xs text-muted leading-relaxed">
                {paymentSettings?.online.description || (!isOnlineActive ? "پرداخت آنلاین درگاه در حال حاضر غیرفعال است." : "پرداخت سریع، امن و آنی با تمامی کارت‌های بانکی عضو شبکه شتاب")}
              </p>
            </div>
          </label>

          <label
            className={`btn-press flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
              !isDigipayActive ? "cursor-not-allowed border-line/70 bg-surface opacity-60" : paymentMethod === "digipay"
                ? "border-blue-500 bg-blue-500/5 ring-1 ring-blue-500"
                : "border-line/70 bg-surface hover:border-blue-500/40"
            }`}
          >
            <input
              type="radio"
              name="paymentMethodOption"
              value="digipay"
              aria-label="پرداخت با دیجی‌پی"
              disabled={!isDigipayActive}
              checked={paymentMethod === "digipay"}
              onChange={() => isDigipayActive && setPaymentMethod("digipay")}
              className="mt-1 text-blue-600"
            />
            <div>
              <span className="font-bold text-sm text-ink block">
                {paymentSettings?.installments.title || `🔷 پرداخت با دیجی‌پی${effectiveDigipayInstallments ? " (اقساطی و اعتباری)" : ""}`}
              </span>
              <p className="mt-1 text-xs text-muted leading-relaxed">
                {paymentSettings?.installments.description || (!effectiveDigipayAvailable ? "پرداخت با دیجی‌پی در حال حاضر در دسترس نیست؛ روش دیگری را انتخاب کنید." : effectiveDigipayInstallments ? "پرداخت اقساطی برای دارندگان اعتبار دیجی‌پی، یا پرداخت از کیف پول و درگاه دیجی‌پی" : "پرداخت از طریق درگاه دیجی‌پی")}
              </p>
            </div>
          </label>

          <label
            className={`btn-press flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-all ${
              !isCardToCardActive ? "cursor-not-allowed border-line/70 bg-surface opacity-60" : paymentMethod === "card_to_card"
                ? "border-brand bg-brand/5 ring-1 ring-brand"
                : "border-line/70 bg-surface hover:border-brand/40"
            }`}
          >
            <input
              type="radio"
              name="paymentMethodOption"
              value="card_to_card"
              aria-label="کارت‌به‌کارت و ثبت فیش"
              disabled={!isCardToCardActive}
              checked={paymentMethod === "card_to_card"}
              onChange={() => isCardToCardActive && setPaymentMethod("card_to_card")}
              className="mt-1 text-brand"
            />
            <div>
              <span className="font-bold text-sm text-ink block">
                {paymentSettings?.cardToCard.title || "🏦 کارت‌به‌کارت و ثبت فیش (پرداخت آفلاین)"}
              </span>
              <p className="mt-1 text-xs text-muted leading-relaxed">
                {paymentSettings?.cardToCard.description || (bankAccount ? "انتقال وجه کارت‌به‌کارت یا پایا و ثبت شماره پیگیری و تصویر فیش واریز" : "کارت‌به‌کارت در حال حاضر در دسترس نیست؛ لطفاً پرداخت آنلاین را انتخاب کنید.")}
              </p>
            </div>
          </label>
        </div>

        {paymentMethod === "digipay" && isDigipayActive && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs sm:text-sm text-blue-950">
            <div className="flex items-center gap-2 font-bold text-blue-950 mb-2">
              <span className="text-base">✨</span>
              <span>{effectiveDigipayInstallments ? "پرداخت اقساطی و اعتباری دیجی‌پی:" : "پرداخت با دیجی‌پی:"}</span>
            </div>
            <ul className="space-y-1.5 text-xs text-blue-900 list-disc list-inside">
              {effectiveDigipayInstallments && <li>امکان پرداخت اقساطی مطابق اعتبار و شرایط نمایش‌داده‌شده در دیجی‌پی</li>}
              <li>روش‌های پرداخت قابل استفاده و شرایط آن‌ها را در درگاه دیجی‌پی مشاهده می‌کنید.</li>
              <li>پس از تأیید سفارش، مستقیماً به درگاه پرداخت هوشمند دیجی‌پی منتقل خواهید شد.</li>
            </ul>
          </div>
        )}

        {paymentMethod === "card_to_card" && isCardToCardActive && bankAccount && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs sm:text-sm text-stone-800">
            <h3 className="font-bold text-amber-950">مشخصات حساب جهت واریز کارت‌به‌کارت</h3>
            <BankAccountDetails account={bankAccount} />
          </div>
        )}
      </section>

      {/* 6. Order Summary & Payment Button */}
      <aside className="rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-[var(--shadow-card)]">
        <h2 className="mb-4 text-base font-bold text-ink border-b border-line/60 pb-3">مجموع و پرداخت نهایی</h2>
        {itemsQuote ? <section aria-label="قیمت کالاها برای روش تحویل انتخاب‌شده" className="mb-4 space-y-2 rounded-xl bg-surface-sunken/60 p-3 text-xs">
          <h3 className="font-bold">{isPickup ? "قیمت و موجودی مرکز تحویل انتخاب‌شده" : "قیمت کالاهای قابل ارسال"}</h3>
          {itemsQuote.lines.map((line, index) => <div key={`${line.lotCode}:${line.packSizeG}:${index}`} className="flex flex-wrap justify-between gap-2 border-t border-line/50 pt-2">
            <span>{line.varietyNameFa} — <Weight valueG={line.packSizeG} /> × {line.packs.toLocaleString("fa-IR")} بسته<br /><span className="text-muted">محموله {line.lotCode}</span></span>
            <Price amountRial={line.lineTotalRial} className="font-bold" />
          </div>)}
        </section> : !itemsError && <p role="status" className="mb-4 text-sm text-muted">در حال بررسی قیمت و موجودی برای روش تحویل انتخاب‌شده…</p>}
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted">جمع کالاها</dt>
            <dd>
              {itemsQuote ? <Price amountRial={subtotalRial} /> : <span className="text-muted">پس از بررسی موجودی</span>}
            </dd>
          </div>

          {appliedCoupon && (
            <div className="flex justify-between text-success">
              <dt>تخفیف کد ({appliedCoupon.code})</dt>
              <dd>
                −<Price amountRial={couponDiscount} />
              </dd>
            </div>
          )}

          {redeemPoints && maxDiscountRial > 0 && (
            <div className="flex justify-between text-success">
              <dt>تخفیف امتیاز وفاداری</dt>
              <dd>
                −<Price amountRial={pointsDiscount} />
              </dd>
            </div>
          )}

          <div className="flex justify-between">
            <dt className="text-muted">
              {isPickup
                ? "روش تحویل: حضوری در انبار"
                : `شیوه تحویل (${methodsToDisplay.find((m) => m.code === shippingMethod)?.badgeFa ?? "انتخاب نشده"})`}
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

          <div className="flex justify-between">
            <dt className="text-muted">روش انتخابی پرداخت</dt>
            <dd className="font-medium text-ink">
              {paymentMethod === "digipay"
                ? (effectiveDigipayInstallments ? "درگاه دیجی‌پی (اقساطی و اعتباری)" : "درگاه دیجی‌پی")
                : paymentMethod === "online"
                ? "درگاه پرداخت آنلاین شتاب"
                : "کارت‌به‌کارت (ثبت فیش واریزی)"}
            </dd>
          </div>

          <div className="flex justify-between border-t border-line pt-2 font-semibold text-base" aria-live="polite">
            <dt>مبلغ نهایی قابل پرداخت</dt>
            <dd className="text-brand-strong">
              {deliveryReady ? <Price amountRial={totalRial} /> : <span className="text-sm text-muted">پس از تأیید روش تحویل</span>}
            </dd>
          </div>
        </dl>

        {paymentMethod !== "card_to_card" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canSubmit) return;
              const formData = new FormData(e.currentTarget);
              startTransition(async () => {
                await handleSubmit(formData);
              });
            }}
            className="mt-5"
          >
            <input type="hidden" name="cartId" value={cartId} />
            <input type="hidden" name="addressId" value={addressId} />
            <input type="hidden" name="deliveryMethod" value={deliveryMethod} />
            <input type="hidden" name="pickupLocationId" value={isPickup ? selectedPickupLocationId : ""} />
            <input type="hidden" name="shippingMethod" value={shippingMethod} />
            <input type="hidden" name="couponCode" value={appliedCoupon?.code ?? ""} />
            <input type="hidden" name="pointsToRedeem" value={redeemPoints ? maxPoints : 0} />
            <input type="hidden" name="expectedSubtotalRial" value={itemsQuote ? subtotalRial : ""} />
            <input type="hidden" name="expectedTotalRial" value={deliveryReady ? totalRial : ""} />
            <input type="hidden" name="paymentMethod" value={paymentMethod} />
            <button
              type="submit"
              disabled={!canSubmit}
              className={`btn-press flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3.5 font-bold text-white shadow-xs transition disabled:opacity-50 ${
                paymentMethod === "digipay"
                  ? "bg-blue-600 hover:bg-blue-700 active:bg-blue-800"
                  : "bg-brand hover:bg-brand-strong active:bg-brand-strong"
              }`}
            >
              {isPending || isNavigatingToGateway ? (
                <span>
                  {paymentMethod === "digipay"
                    ? "در حال اتصال به درگاه دیجی‌پی…"
                    : "در حال انتقال به درگاه بانکی…"}
                </span>
              ) : (
                <>
                  {paymentMethod === "digipay" ? (
                    <>
                      <span className="text-lg">🔷</span>
                      <span>پرداخت با دیجی‌پی{effectiveDigipayInstallments ? " (اقساطی / اعتباری)" : ""}</span>
                    </>
                  ) : (
                    <>
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                      <span>پرداخت آنلاین و انتقال به شاپرک</span>
                    </>
                  )}
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => {
                setModalValidationError(null);
                setIsReceiptModalOpen(true);
              }}
              disabled={!canSubmit}
              className="btn-press flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3.5 font-bold text-white shadow-xs transition hover:bg-brand-strong active:bg-brand-strong disabled:opacity-50"
            >
              {isPending || isNavigatingToGateway ? (
                <span>در حال ثبت سفارش…</span>
              ) : (
                <>
                  <span>🏦</span>
                  <span>ثبت اطلاعات فیش و نهایی‌سازی سفارش</span>
                </>
              )}
            </button>
          </div>
        )}

        {itemsError && <div className="mt-3 text-sm text-danger" role="alert">
          <p>{itemsError}</p>
          <button type="button" onClick={() => setQuoteRetry((retry) => retry + 1)} disabled={isPending} className="mt-2 underline">تلاش مجدد برای بررسی قیمت و موجودی</button>
        </div>}
        {shippingError && !isPickup && (
          <div className="mt-3 text-sm text-danger" role="alert">
            <p>{shippingError}</p>
            <button type="button" onClick={() => setQuoteRetry((retry) => retry + 1)} disabled={isPending} className="mt-2 underline">
              تلاش مجدد برای محاسبه ارسال
            </button>
          </div>
        )}
        {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      </aside>

      {/* Card-to-Card Pop-up Modal */}
      {isReceiptModalOpen && bankAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in">
          <div
            className="w-full max-w-lg rounded-2xl bg-surface p-6 sm:p-7 shadow-2xl border border-line max-h-[90vh] overflow-y-auto"
            dir="rtl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="text-base font-bold text-ink flex items-center gap-2">
                <span>🏦</span>
                <span>ثبت فیش واریز کارت‌به‌کارت</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(false)}
                className="text-muted hover:text-ink text-xl font-bold p-1 leading-none"
              >
                ✕
              </button>
            </div>

            <div className="my-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-stone-800 leading-relaxed">
              مبلغ قابل پرداخت: <strong className="text-brand text-sm font-bold"><Price amountRial={totalRial} /></strong>
              <BankAccountDetails account={bankAccount} />
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  شماره پیگیری / شماره ارجاع تراکنش <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  placeholder="مثال: 94827103 یا 123456789"
                  value={receiptTrackingCode}
                  onChange={(e) => setReceiptTrackingCode(toLatinDigits(e.target.value))}
                  className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2.5 text-sm focus:bg-surface focus:border-brand focus:outline-none"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  ۴ رقم آخر کارت واریزکننده <span className="text-danger">*</span>
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="مثال: 5821"
                  value={cardLastFour}
                  onChange={(e) => setCardLastFour(toLatinDigits(e.target.value).replace(/\D/g, ""))}
                  className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2.5 text-sm text-center font-mono tracking-widest focus:bg-surface focus:border-brand focus:outline-none"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  تصویر فیش واریزی (اختیاری اما تسریع‌کننده تأیید)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => void handleReceiptUpload(e.target.files?.[0])}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingReceipt}
                    className="btn-press rounded-xl border border-line bg-surface-sunken px-4 py-2 text-xs font-bold text-ink hover:border-brand/60 disabled:opacity-50"
                  >
                    {uploadingReceipt ? "در حال آپلود…" : "📷 انتخاب تصویر فیش از گالری / دستگاه"}
                  </button>
                  {receiptImageUrl && (
                    <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                      ✓ تصویر فیش پیوست شد
                    </span>
                  )}
                </div>
                {receiptUploadError && (
                  <p className="mt-1.5 text-xs text-danger font-medium">{receiptUploadError}</p>
                )}
                {receiptImageUrl && (
                  <div className="mt-2 relative inline-block">
                    <img
                      src={receiptImageUrl}
                      alt="فیش واریزی"
                      className="h-28 rounded-lg border border-line object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptImageUrl("")}
                      className="absolute -top-2 -left-2 rounded-full bg-red-600 text-white w-5 h-5 flex items-center justify-center text-xs"
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-ink mb-1.5">
                  یادداشت یا توضیحات واریز (اختیاری)
                </label>
                <textarea
                  rows={2}
                  placeholder="مثال: واریز از طریق همراه بانک ملی در ساعت ۱۱:۳۰"
                  value={receiptNote}
                  onChange={(e) => setReceiptNote(e.target.value)}
                  className="w-full rounded-xl border border-line bg-surface-sunken/40 px-3.5 py-2 text-xs text-ink focus:bg-surface focus:border-brand focus:outline-none"
                />
              </div>

              {modalValidationError && (
                <p className="text-xs font-bold text-danger bg-red-50 p-2.5 rounded-lg border border-red-200">
                  ⚠️ {modalValidationError}
                </p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(false)}
                className="btn-press rounded-xl px-4 py-2 text-xs font-bold text-muted hover:text-ink"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={submitCardToCardOrder}
                disabled={!canSubmit || uploadingReceipt}
                className="btn-press rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-brand-strong disabled:opacity-50"
              >
                {isPending ? "در حال ثبت سفارش…" : "تأیید فیش و ثبت نهایی سفارش"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Payment Gateway Loading/Waiting Overlay */}
      {isNavigatingToGateway && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div
            className="w-full max-w-sm rounded-2xl bg-surface p-7 text-center shadow-2xl border border-line flex flex-col items-center animate-in zoom-in-95 duration-200"
            dir="rtl"
          >
            <div className="relative mb-5 flex items-center justify-center">
              <div className="absolute h-24 w-24 rounded-full bg-brand/20 animate-ping duration-1000" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-brand/10 border-2 border-brand/30 shadow-inner">
                <svg className="animate-spin absolute h-20 w-20 text-brand" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-15" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" />
                  <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                <svg className="h-8 w-8 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
            </div>

            <h3 className="text-lg font-bold text-ink">
              {paymentMethod === "digipay"
                ? "در حال اتصال به درگاه دیجی‌پی…"
                : paymentMethod === "card_to_card"
                ? "در حال ثبت سفارش و اطلاعات فیش…"
                : "در حال انتقال امن به درگاه بانکی…"}
            </h3>

            <p className="mt-2 text-xs sm:text-sm text-muted leading-relaxed">
              {paymentMethod === "card_to_card"
                ? "لطفاً چند لحظه شکیبا باشید، اطلاعات سفارش و فیش واریزی شما در حال ثبت است."
                : "در حال اتصال مستقیم به درگاه پرداخت شاپرک هستیم. لطفاً چند لحظه شکیبا باشید."}
            </p>

            <div className="mt-4 w-full rounded-xl bg-surface-sunken p-3 text-xs text-muted flex items-center justify-between border border-line/60">
              <span>مبلغ نهایی سفارش:</span>
              <span className="font-bold text-sm text-brand-strong">
                <Price amountRial={totalRial} />
              </span>
            </div>

            <div className="mt-4 flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-xl px-3 py-2 border border-amber-200/70">
              <span>⚠️</span>
              <span>لطفاً صفحه را نبندید و دکمه بازگشت را نزنید.</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
