"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BrandSeal } from "./BrandSeal";
import { SITE_NAME_FA, SITE_TAGLINE_FA } from "../modules/seo/structured-data";
import { SUPPORT_CONTACTS } from "../modules/support/contacts";
import { toLatinDigits } from "../globals/digits";

interface CartSummary {
  itemCount: number;
  isLoggedIn: boolean;
}

interface ItemAddedDetail {
  varietyId: string;
  varietyName: string;
  packSizeG: number;
}

export function HeaderClient({ shippingLabels }: { shippingLabels: string[] }) {
  const pathname = usePathname();
  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [isPopping, setIsPopping] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isPassportModalOpen, setIsPassportModalOpen] = useState(false);
  const [passportCode, setPassportCode] = useState("");
  const [passportError, setPassportError] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch initial summary
  const fetchSummary = () => {
    fetch("/api/cart-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CartSummary | null) => {
        if (data) setSummary(data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    fetchSummary();
  }, [pathname]);

  // Listen to optimistic cart updates from AddToCartButton
  useEffect(() => {
    const handleItemAdded = (event: Event) => {
      const customEvent = event as CustomEvent<ItemAddedDetail>;
      const detail = customEvent.detail;

      // Optimistic bump
      setSummary((prev) => ({
        itemCount: (prev?.itemCount ?? 0) + 1,
        isLoggedIn: prev?.isLoggedIn ?? false,
      }));

      // Trigger pop animation on cart badge
      setIsPopping(true);
      setTimeout(() => setIsPopping(false), 400);

      // Show toast
      if (detail?.varietyName) {
        if (detail.packSizeG < 1000) {
          setToastMessage(`پک تست پخت خانگی (${detail.packSizeG} گرمی) ${detail.varietyName} به سبد افزوده شد.`);
        } else {
          const kg = Math.round(detail.packSizeG / 1000);
          setToastMessage(`کیسه ${kg} کیلویی ${detail.varietyName} به سبد افزوده شد.`);
        }
      } else {
        setToastMessage("محصول به سبد خرید اضافه شد.");
      }

      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => {
        setToastMessage(null);
      }, 3500);

      // Re-fetch in background to sync true database state
      setTimeout(fetchSummary, 600);
    };

    window.addEventListener("cart:item-added", handleItemAdded);
    return () => {
      window.removeEventListener("cart:item-added", handleItemAdded);
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  const router = useRouter();

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  // Close passport modal on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isPassportModalOpen) {
        setIsPassportModalOpen(false);
        setPassportError(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPassportModalOpen]);

  const normalizeLotCode = (input: string): string => {
    return toLatinDigits(input).trim().toUpperCase().replace(/[\s_]+/g, "-");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = toLatinDigits(searchQuery).trim();
    if (!clean) return;
    const lotCandidate = normalizeLotCode(clean);
    // If lot code format (e.g. THM-1405-03 or THM-1405), go to lot passport
    if (/^[A-Z]{2,4}-\d{4}(-\d{1,2})?$/.test(lotCandidate)) {
      router.push(`/lot/${lotCandidate}`);
    } else {
      router.push(`/?search=${encodeURIComponent(clean)}`);
    }
  };

  const handlePassportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeLotCode(passportCode);
    if (!clean) {
      setPassportError("لطفاً کد محموله را وارد نمایید.");
      return;
    }
    if (!/^[A-Z0-9]{2,5}-\d{4}(-\w+)?$/i.test(clean) && !/^[A-Z0-9]{4,8}$/i.test(clean)) {
      setPassportError("فرمت کد نامعتبر است (الگوی صحیح: NED-1405-01)");
      return;
    }
    setIsPassportModalOpen(false);
    setPassportError(null);
    router.push(`/lot/${clean}`);
  };

  const normalizedQuery = toLatinDigits(searchQuery).trim();
  const isLotCandidate =
    normalizedQuery.includes("-") ||
    /^[a-zA-Z]{2,4}[\s\-_]\d/i.test(normalizedQuery) ||
    /^[a-zA-Z]{2,4}$/i.test(normalizedQuery);

  return (
    <header className="sticky top-0 z-40 w-full transition-all">
      {/* Toast Notification for Add-to-cart (Centered robustly in RTL) */}
      {toastMessage && (
        <div className="fixed top-24 inset-x-0 mx-auto w-fit max-w-md z-50 flex items-center gap-3 rounded-xl border border-accent bg-surface px-5 py-3 text-sm text-ink shadow-[var(--shadow-luxury)] animate-in fade-in slide-in-from-top-4 duration-200">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-success/20 text-success font-bold">
            ✓
          </span>
          <span className="font-medium">{toastMessage}</span>
          <a
            href="/cart"
            className="btn-press rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            مشاهده سبد
          </a>
        </div>
      )}


      {/* 1. Top Trust Ribbon (نوار فوقانی اصالت و اعتماد) */}
      <div className="w-full bg-[#11331d] text-[#e3dcce] border-b border-[#255030]/60 text-xs py-1.5 px-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
            <span className="text-accent font-bold">🌾 برنج ۱۰۰٪ اصیل ایرانی</span>
            <span className="text-[#3d6e49] hidden sm:inline">·</span>
            <span className="hidden sm:inline text-muted-foreground text-[11px] text-[#cfc7b4]">
              شناسنامه دار با گواهی آزمایشگاهی خلوص و عطر · ضمانت مرجوعی ۱۰ روزه پخت
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0 text-[11px]">
            <a
              href="/guides#shipping"
              className="hover:text-accent transition hidden md:inline-flex items-center gap-1 text-[#d8d1be]"
            >
              <span className="max-w-72 truncate" title={shippingLabels.join("، ")}>{shippingLabels.length > 0 ? `🚚 ${shippingLabels.join("، ")}` : "اطلاعات ارسال"}</span>
            </a>
            <span className="text-[#315739] hidden md:inline">|</span>
            <a
              href={SUPPORT_CONTACTS.phonePrimaryTel}
              dir="ltr"
              className="hover:text-accent font-semibold transition text-[#ebdcb9] flex items-center gap-1"
            >
              <span>{SUPPORT_CONTACTS.phonePrimaryFa}</span>
              <span className="text-[10px]">📞</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Main Brand Row (بخش اصلی برندینگ و کنترل‌ها) */}
      <div className="w-full border-b border-line bg-surface/96 backdrop-blur-md shadow-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:py-3.5">
          {/* Right: Authentic Seal & Persian Typography */}
          <a href="/" className="group flex items-center gap-3 shrink-0">
            <BrandSeal className="h-10 w-10 sm:h-12 sm:w-12 shrink-0 transition-transform duration-300 group-hover:scale-105 drop-shadow-sm" />
            <div className="flex flex-col">
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-accent transition group-hover:text-accent-gold">
                {SITE_TAGLINE_FA}
              </span>
              <span className="text-2xl sm:text-3xl font-extrabold leading-tight text-brand-strong tracking-tight">
                {SITE_NAME_FA}
              </span>
            </div>
          </a>

          {/* Center: Smart Search & Lot Code Lookup */}
          <div className="hidden md:block flex-1 max-w-md mx-4">
            <form onSubmit={handleSearchSubmit} className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی رقم یا کد محموله گونی (مثلاً HSH-1405)..."
                className="w-full rounded-full border border-line bg-surface-sunken/80 ps-4 pe-24 py-2 text-xs text-ink placeholder:text-muted transition focus:border-brand focus:bg-surface focus:shadow-xs focus:outline-none"
              />
              <button
                type="submit"
                aria-label="جستجو یا استعلام"
                className="btn-press absolute end-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full bg-brand px-3 py-1 text-[11px] font-semibold text-white hover:bg-brand-strong"
              >
                <span>{isLotCandidate ? "استعلام" : "جستجو"}</span>
                <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
            </form>
          </div>

          {/* Left: Actions (Account, Cart, Mobile Menu) */}
          <div className="flex items-center gap-2 sm:gap-3 text-sm">
            {/* User Account / Profile */}
            <a
              href={summary?.isLoggedIn ? "/account" : "/login?redirect=/account"}
              className="btn-press flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs sm:text-sm font-medium text-ink transition hover:border-brand hover:text-brand hover:bg-surface-sunken"
            >
              <svg className="h-4 w-4 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span className="hidden sm:inline">{summary?.isLoggedIn ? "پروفایل من" : "ورود"}</span>
            </a>

            {/* Luxury Cart Button */}
            <a
              href="/cart"
              className="btn-press relative flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-brand-strong"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span className="hidden sm:inline">سبد خرید</span>
              {summary && summary.itemCount > 0 ? (
                <span
                  className={`tabular flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white shadow-xs ${
                    isPopping ? "animate-pop-badge" : ""
                  }`}
                >
                  {summary.itemCount.toLocaleString("fa-IR")}
                </span>
              ) : null}
            </a>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="باز کردن منو"
              className="btn-press md:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink hover:text-brand hover:border-brand"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {mobileMenuOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* 3. Sub-Nav Variety Ribbon (نوار دسته‌بندی ارقام و تمایزها) */}
      <div className="w-full border-b border-line/70 bg-surface-sunken/60 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs">
          <nav className="flex items-center gap-2 sm:gap-4 overflow-x-auto no-scrollbar scroll-smooth">
            {[
              { href: "/", label: "همه ارقام برنج", icon: "🌾" },
              { href: "/category/tarom-hashemi", label: "طارم و هاشمی اعلا", icon: "⭐" },
              { href: "/category/second-crop", label: "کشت دوم (فوق‌عطر)", icon: "👑" },
              { href: "/category/domsiah", label: "دمسیاه استخوانی", icon: "💎" },
              { href: "/category/fajr-va-neda", label: "فجر و ندا", icon: "🌾" },
              { href: "/category/nim-daneh", label: "نیم‌دانه و سرلاشه", icon: "🍚" },
            ].map(({ href, label, icon }) => {
              const isSelected = pathname === href;
              return (
                <a
                  key={href}
                  href={href}
                  className={`btn-press shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs transition ${
                    isSelected
                      ? "bg-brand/10 font-bold text-brand-strong border border-brand/20"
                      : "text-muted hover:text-brand-strong hover:bg-surface"
                  }`}
                >
                  <span className="text-[11px]">{icon}</span>
                  <span>{label}</span>
                </a>
              );
            })}
          </nav>

          {/* Quick link to Customer Guide & Lot Passport lookup */}
          <div className="hidden lg:flex items-center gap-2 shrink-0 text-xs">
            <a
              href="/guides"
              className={`btn-press inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold transition ${
                pathname?.startsWith("/guides")
                  ? "border-brand/30 bg-brand/10 text-brand-strong"
                  : "border-line bg-surface text-ink hover:border-brand hover:text-brand"
              }`}
            >
              <span>📖 راهنمای مشتریان</span>
            </a>
            <button
              type="button"
              onClick={() => setIsPassportModalOpen(true)}
              className="btn-press inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/5 px-2.5 py-0.5 text-accent font-semibold hover:bg-accent/15 transition cursor-pointer"
            >
              <span>📜 استعلام شناسنامه محموله</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="w-full border-b border-line bg-surface p-4 shadow-xl md:hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <form onSubmit={handleSearchSubmit} className="mb-4">
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی رقم یا کد محموله گونی..."
                className="w-full rounded-lg border border-line bg-surface-sunken px-3.5 py-2.5 text-xs text-ink focus:border-brand focus:outline-none"
              />
              <button
                type="submit"
                className="btn-press absolute left-2 top-1/2 -translate-y-1/2 rounded-md bg-brand px-2.5 py-1 text-xs text-white"
              >
                {isLotCandidate ? "استعلام" : "جستجو"}
              </button>
            </div>
          </form>

          <div className="mb-3 text-[11px] font-bold text-muted uppercase tracking-wider">
            دسته‌بندی ارقام برنج ایرانی:
          </div>
          <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
            {[
              { href: "/", label: "همه ارقام برنج" },
              { href: "/category/tarom-hashemi", label: "طارم و هاشمی" },
              { href: "/category/second-crop", label: "کشت دوم معطر" },
              { href: "/category/domsiah", label: "دمسیاه استخوانی" },
              { href: "/category/fajr-va-neda", label: "فجر و ندا" },
              { href: "/category/nim-daneh", label: "نیم‌دانه ممتاز" },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-line/60 bg-surface-sunken p-2 font-medium text-ink hover:text-brand"
              >
                {label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setIsPassportModalOpen(true);
              }}
              className="rounded-lg border border-accent/40 bg-accent/5 p-2 font-semibold text-accent hover:bg-accent/10 text-right"
            >
              📜 استعلام شناسنامه
            </button>
          </div>

          <div className="border-t border-line pt-3 flex flex-col gap-2 text-xs">
            <a href="/guides" onClick={() => setMobileMenuOpen(false)} className="py-1 text-ink hover:text-brand">
              📖 راهنمای خرید و نگهداری برنج
            </a>
            <a href="/support" onClick={() => setMobileMenuOpen(false)} className="py-1 text-ink hover:text-brand">
              📞 پشتیبانی و تماس مستقیم
            </a>
            <a
              href={summary?.isLoggedIn ? "/account" : "/login?redirect=/account"}
              onClick={() => setMobileMenuOpen(false)}
              className="py-1 font-semibold text-brand hover:underline"
            >
              {summary?.isLoggedIn ? "🎫 ورود به پنل کاربری" : "🔑 ورود به حساب کاربری"}
            </a>
          </div>
        </div>
      )}

      {/* Lightweight Lot Passport Verifier Modal */}
      {isPassportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="passport-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsPassportModalOpen(false);
              setPassportError(null);
            }
          }}
        >
          <div className="relative w-full max-w-lg rounded-2xl border border-line bg-surface p-6 sm:p-8 shadow-[var(--shadow-luxury)] text-ink">
            <button
              type="button"
              onClick={() => {
                setIsPassportModalOpen(false);
                setPassportError(null);
              }}
              aria-label="بستن"
              className="btn-press absolute top-4 left-4 flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted hover:text-ink hover:border-brand"
            >
              ✕
            </button>

            <div className="flex items-center gap-2.5 mb-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent text-lg font-bold">
                📜
              </span>
              <div>
                <h3 id="passport-modal-title" className="text-lg font-bold text-ink">
                  استعلام شناسنامه محموله برنج (Lot Passport)
                </h3>
                <p className="text-xs text-muted">
                  شفافیت آزمایشگاهی از شالیزار تا سفره
                </p>
              </div>
            </div>

            <p className="text-xs text-muted leading-relaxed mt-3 mb-5">
              کد شناسنامه درج‌شده روی کیسه یا بارکد متقال برنج را وارد فرمایید تا شهر و استان شالیزار، سال برداشت دقیق شمسی، درجه استاندارد و گواهی سنجش خلوص را ملاحظه کنید.
            </p>

            <form onSubmit={handlePassportSubmit} className="space-y-4">
              <div>
                <label htmlFor="passport-code-input" className="block text-xs font-semibold text-ink mb-1.5">
                  کد یکتای محموله:
                </label>
                <div className="relative">
                  <input
                    id="passport-code-input"
                    type="text"
                    autoFocus
                    placeholder="مثلاً NED-1405-01 یا FJR-1405-02"
                    value={passportCode}
                    onChange={(e) => {
                      setPassportCode(toLatinDigits(e.target.value).toUpperCase());
                      setPassportError(null);
                    }}
                    className="ltr-run w-full rounded-xl border border-line bg-surface-sunken px-4 py-3 text-center text-base font-mono font-bold tracking-wider text-ink focus:border-brand focus:bg-surface focus:outline-none transition"
                    dir="ltr"
                  />
                </div>
                {passportError && (
                  <p className="mt-1.5 text-xs text-danger">{passportError}</p>
                )}
              </div>

              {/* Sample Chips for Fast Verification */}
              <div>
                <span className="text-[11px] text-muted block mb-1.5">
                  نمونه کدهای فعال شالیزارهای شمال:
                </span>
                <div className="flex flex-wrap gap-2">
                  {["NED-1405-01", "FJR-1405-02", "FJR-1405-ND"].map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setPassportCode(code);
                        setPassportError(null);
                      }}
                      className="ltr-run btn-press rounded-lg border border-line/70 bg-surface-sunken/80 px-2.5 py-1 text-xs font-mono text-muted hover:border-brand hover:text-brand"
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-line/50">
                <button
                  type="button"
                  onClick={() => {
                    setIsPassportModalOpen(false);
                    setPassportError(null);
                  }}
                  className="btn-press rounded-xl px-4 py-2 text-xs font-semibold text-muted hover:text-ink"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="btn-press flex items-center gap-1.5 rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-strong shadow-xs transition"
                >
                  <span>مشاهده شناسنامه و آزمون آزمایشگاهی</span>
                  <span>←</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
}
