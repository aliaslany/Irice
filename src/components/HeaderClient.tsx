"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import { BrandSeal } from "./BrandSeal";
import { SITE_NAME_FA, SITE_TAGLINE_FA } from "../modules/seo/structured-data";

interface CartSummary {
  itemCount: number;
  isLoggedIn: boolean;
}

interface ItemAddedDetail {
  varietyId: string;
  varietyName: string;
  packSizeG: number;
}

export function HeaderClient() {
  const pathname = usePathname();
  const [summary, setSummary] = useState<CartSummary | null>(null);
  const [isPopping, setIsPopping] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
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
          setToastMessage(`بسته نمونه آزمایشی (${detail.packSizeG} گرمی) ${detail.varietyName} به سبد افزوده شد.`);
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

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const query = searchQuery.trim();
    // If lot code format, go to lot passport
    if (query.toUpperCase().includes("-")) {
      window.location.href = `/lot/${query.toUpperCase()}`;
    } else {
      window.location.href = `/?search=${encodeURIComponent(query)}`;
    }
  };

  const isLotCandidate = searchQuery.trim().includes("-") || /^[a-zA-Z]{2,4}/i.test(searchQuery.trim());

  return (
    <header className="sticky top-0 z-40 w-full transition-all">
      {/* Toast Notification for Add-to-cart */}
      {toastMessage && (
        <div className="fixed top-24 start-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-accent bg-surface px-5 py-3 text-sm text-ink shadow-[var(--shadow-luxury)] animate-in fade-in slide-in-from-top-4 duration-200">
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
              <span>🚚 ارسال با پست، تیپاکس و باربری</span>
            </a>
            <span className="text-[#315739] hidden md:inline">|</span>
            <a
              href="tel:02188223344"
              dir="ltr"
              className="hover:text-accent font-semibold transition text-[#ebdcb9] flex items-center gap-1"
            >
              <span>۰۲۱ - ۸۸ ۲۲ ۳۳ ۴۴</span>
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
              { href: "/?grain=tarom", label: "طارم و هاشمی اعلا", icon: "⭐" },
              { href: "/?cycle=second", label: "کشت دوم (فوق‌عطر)", icon: "👑" },
              { href: "/?grain=domsiah", label: "دمسیاه استخوانی", icon: "💎" },
              { href: "/?grain=broken", label: "نیم‌دانه و سرلاشه", icon: "🍚" },
            ].map(({ href, label, icon }) => {
              const isSelected = pathname === "/" && href === "/";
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

          {/* Quick link to Lot Passport lookup */}
          <div className="hidden lg:flex items-center gap-3 shrink-0 text-xs">
            <a
              href="/guides#passport"
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/5 px-2.5 py-0.5 text-accent font-semibold hover:bg-accent/10 transition"
            >
              <span>📜 سامانه شناسنامه و استعلام QR</span>
            </a>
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
              { href: "/?grain=tarom", label: "طارم و هاشمی" },
              { href: "/?cycle=second", label: "کشت دوم معطر" },
              { href: "/?grain=domsiah", label: "دمسیاه استخوانی" },
              { href: "/?grain=broken", label: "نیم‌دانه ممتاز" },
              { href: "/guides#passport", label: "استعلام شناسنامه QR" },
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
    </header>
  );
}
