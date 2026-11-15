"use client";

import { useRef, useState, useTransition } from "react";
import { toPersianDigits, toLatinDigits } from "../../globals/digits";
import { updateCustomerProfileAction } from "../_actions/identity-actions";

interface ProfileEditorProps {
  customer: {
    id: string;
    mobile: string;
    displayName: string | null;
    avatarUrl?: string | null;
    email?: string | null;
    nationalCode?: string | null;
    bio?: string | null;
  };
}

export function ProfileEditor({ customer }: ProfileEditorProps) {
  const [displayName, setDisplayName] = useState(customer.displayName ?? "");
  const [email, setEmail] = useState(customer.email ?? "");
  const [nationalCode, setNationalCode] = useState(customer.nationalCode ?? "");
  const [bio, setBio] = useState(customer.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(customer.avatarUrl ?? null);

  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setFeedback({ type: "error", text: "فایل انتخابی باید از نوع JPG، PNG یا WebP باشد." });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: "error", text: "حجم تصویر نباید بیشتر از ۵ مگابایت باشد." });
      return;
    }

    setUploading(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/account/avatar", {
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "آپلود تصویر نمایه با خطا مواجه شد.");
      }
      setAvatarUrl(result.avatarUrl);
      setFeedback({ type: "success", text: "تصویر نمایه با موفقیت تغییر کرد." });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "خطا در آپلود تصویر" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleAvatarDelete = async () => {
    setUploading(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/account/avatar", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        throw new Error(result.error ?? "حذف تصویر نمایه با خطا مواجه شد.");
      }
      setAvatarUrl(null);
      setFeedback({ type: "success", text: "تصویر نمایه با موفقیت حذف شد." });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "خطا در حذف تصویر" });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const result = await updateCustomerProfileAction({
        displayName,
        email,
        nationalCode,
        bio,
      });

      if (!result.ok) {
        setFeedback({ type: "error", text: result.error ?? "ذخیره تغییرات با خطا مواجه شد." });
      } else {
        setFeedback({ type: "success", text: "اطلاعات حساب کاربری شما با موفقیت به‌روزرسانی شد." });
      }
    });
  };

  return (
    <section className="mb-8 rounded-2xl border border-line/70 bg-surface p-6 sm:p-7 shadow-xs">
      <div className="mb-6 border-b border-line pb-4">
        <h2 className="text-xl font-bold text-ink">👤 مشخصات و اطلاعات کاربری</h2>
        <p className="mt-1 text-xs text-muted">
          اطلاعات هویتی و تصویر نمایه خود را می‌توانید به دلخواه ثبت یا ویرایش کنید.
        </p>
      </div>

      {feedback && (
        <div
          className={`mb-6 rounded-xl border p-3.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Avatar Section */}
      <div className="mb-6 flex flex-wrap items-center gap-5 border-b border-line/60 pb-6">
        <div className="relative">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName || "تصویر نمایه"}
              className="h-20 w-20 rounded-full border-2 border-brand/30 object-cover shadow-sm sm:h-24 sm:w-24"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-stone-300 bg-surface-sunken text-2xl font-bold text-brand sm:h-24 sm:w-24">
              {displayName ? displayName.charAt(0) : "👤"}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-semibold text-ink">تصویر نمایه (آواتار)</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => void handleAvatarUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-brand/10 px-3.5 py-1.5 text-xs font-semibold text-brand transition hover:bg-brand/20 disabled:opacity-50"
            >
              {uploading ? "در حال آپلود…" : "📷 بارگذاری تصویر جدید"}
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleAvatarDelete()}
                className="rounded-lg border border-red-200 bg-red-50/70 px-3.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50"
              >
                حذف تصویر
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted">فرمت‌های مجاز: JPG، PNG یا WebP تا حداکثر ۵ مگابایت</p>
        </div>
      </div>

      {/* Profile Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Display Name */}
          <div>
            <label htmlFor="displayName" className="mb-1.5 block text-xs font-semibold text-ink">
              نام و نام خانوادگی
            </label>
            <input
              id="displayName"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="مثال: محمد احمدی"
              maxLength={128}
              className="w-full rounded-xl border border-line bg-surface-sunken px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white"
            />
          </div>

          {/* Mobile (Read-only) */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              شماره تلفن همراه (تأییدشده)
            </label>
            <div className="flex items-center justify-between rounded-xl border border-line/60 bg-surface-sunken/80 px-3.5 py-2.5 text-sm text-muted">
              <span className="font-mono text-ink" dir="ltr">
                {toPersianDigits(customer.mobile)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                ✓ شماره ورود
              </span>
            </div>
          </div>

          {/* National Code */}
          <div>
            <label htmlFor="nationalCode" className="mb-1.5 block text-xs font-semibold text-ink">
              کد ملی (اختیاری)
            </label>
            <input
              id="nationalCode"
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={toPersianDigits(nationalCode)}
              onChange={(e) => setNationalCode(toLatinDigits(e.target.value).replace(/\D/g, ""))}
              placeholder="مثال: ۰۰۱۲۳۴۵۶۷۸"
              className="w-full rounded-xl border border-line bg-surface-sunken px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white font-mono"
              dir="ltr"
            />
          </div>

          {/* Email */}
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-ink">
              پست الکترونیک (ایمیل - اختیاری)
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              maxLength={255}
              className="w-full rounded-xl border border-line bg-surface-sunken px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white text-left font-mono"
              dir="ltr"
            />
          </div>
        </div>

        {/* Bio / Delivery note */}
        <div>
          <label htmlFor="bio" className="mb-1.5 block text-xs font-semibold text-ink">
            درباره من / یادداشت عمومی سفارش‌ها (اختیاری)
          </label>
          <textarea
            id="bio"
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="توضیح مختصر درباره نحوه ترجیحی تحویل یا یادداشت شخصی..."
            maxLength={2000}
            className="w-full rounded-xl border border-line bg-surface-sunken px-3.5 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white"
          />
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-strong disabled:opacity-60"
          >
            {pending ? "در حال ذخیره…" : "ذخیره تغییرات مشخصات"}
          </button>
        </div>
      </form>
    </section>
  );
}
