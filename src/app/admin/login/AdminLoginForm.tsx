"use client";

import { useState } from "react";
import { adminLoginAction } from "../../_actions/admin-actions";

export function AdminLoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"account" | "token">("account");
  const [pending, setPending] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setPending(true);
    try {
      const result = await adminLoginAction(formData);
      // A successful login redirects server-side and never returns here.
      if (result && !result.ok) setError(result.error ?? "خطایی رخ داد.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form action={handleSubmit} className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
      <div className="flex gap-2" role="group" aria-label="روش ورود">
        <button type="button" disabled={pending} aria-pressed={mode === "account"} onClick={() => { setMode("account"); setError(null); }}
          className={`flex-1 rounded-md px-3 py-2 text-sm ${mode === "account" ? "bg-brand text-white" : "bg-surface-sunken"}`}>
          حساب مدیر
        </button>
        <button type="button" disabled={pending} aria-pressed={mode === "token"} onClick={() => { setMode("token"); setError(null); }}
          className={`flex-1 rounded-md px-3 py-2 text-sm ${mode === "token" ? "bg-brand text-white" : "bg-surface-sunken"}`}>
          توکن مدیریت
        </button>
      </div>
      {mode === "account" ? <>
        <label htmlFor="admin-email" className="text-sm font-medium">ایمیل مدیر</label>
        <input id="admin-email" type="email" name="email" required maxLength={254} disabled={pending}
          className="ltr-run rounded-md border border-line bg-surface-sunken px-3 py-2" dir="ltr" autoComplete="username" />
        <label htmlFor="admin-password" className="text-sm font-medium">رمز عبور</label>
        <input id="admin-password" type="password" name="password" required maxLength={256} disabled={pending}
          className="ltr-run rounded-md border border-line bg-surface-sunken px-3 py-2" dir="ltr" autoComplete="current-password" />
      </> : <>
        <p className="text-sm text-ink-muted">برای ورود اولیه و ساخت حساب مدیران، از توکن مدیریت سرور استفاده کنید.</p>
        <label htmlFor="admin-token" className="text-sm font-medium">توکن مدیریت</label>
        <input id="admin-token" type="password" name="token" required maxLength={4096} disabled={pending}
          className="ltr-run rounded-md border border-line bg-surface-sunken px-3 py-2" dir="ltr" autoComplete="off" />
      </>}
      <button type="submit" disabled={pending} className="rounded-md bg-brand px-4 py-2 font-semibold text-white disabled:opacity-60">
        {pending ? "در حال ورود…" : "ورود"}
      </button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </form>
  );
}
