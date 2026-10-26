/** A gateway return is not proof of payment; the order ledger remains authoritative. */
export function PaymentVerificationNotice() {
  return (
    <div role="alert" className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-stone-800">
      <p className="font-bold">تأیید پرداخت کامل نشد</p>
      <p className="mt-2 leading-relaxed">
        وضعیت سفارش را در حساب کاربری بررسی کنید. اگر مبلغی از حسابتان کم شده، پیش از پرداخت دوباره با پشتیبانی تماس بگیرید.
      </p>
      <a href="/account" className="mt-3 inline-block font-semibold text-brand hover:underline">مشاهدهٔ سفارش‌های من</a>
    </div>
  );
}
