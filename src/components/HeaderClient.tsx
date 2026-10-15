"use client";

import { useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";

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
  const [searchOpen, setSearchOpen] = useState(false);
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
        const kg = Math.round(detail.packSizeG / 1000);
        setToastMessage(`بسته ${kg} کیلویی ${detail.varietyName} به سبد افزوده شد.`);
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

  return (
    <div className="relative flex items-center gap-3 sm:gap-6">
      {/* Toast Notification for Add-to-cart */}
      {toastMessage && (
        <div className="fixed top-20 start-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-brand bg-surface px-4 py-3 text-sm text-ink shadow-[var(--shadow-card)] animate-in fade-in slide-in-from-top-4 duration-200">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-success/15 text-success">
            ✓
          </span>
          <span className="font-medium">{toastMessage}</span>
          <a
            href="/cart"
            className="btn-press rounded-md bg-brand px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-strong"
          >
            مشاهده سبد
          </a>
        </div>
      )}

      {/* Quick Search Form */}
      <div className="hidden lg:block">
        <form onSubmit={handleSearchSubmit} className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی رقم یا کد محموله..."
            className="w-48 rounded-full border border-line bg-surface-sunken px-3.5 py-1.5 text-xs text-ink transition focus:w-60 focus:border-brand focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            aria-label="جستجو"
            className="btn-press absolute left-2 top-1/2 -translate-y-1/2 text-muted hover:text-brand"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>
        </form>
      </div>

      {/* Desktop Main Navigation */}
      <nav aria-label="منوی اصلی" className="hidden md:flex items-center gap-5 text-sm">
        {[
          { href: "/", label: "انواع برنج" },
          { href: "/guides", label: "راهنمای خرید" },
          { href: "/support", label: "پشتیبانی" },
        ].map(({ href, label }) => {
          const isActive = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
          return (
            <a
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`transition hover:text-brand-strong ${
                isActive
                  ? "font-semibold text-brand-strong underline underline-offset-8"
                  : "text-muted"
              }`}
            >
              {label}
            </a>
          );
        })}
      </nav>

      {/* Actions: Account + Cart */}
      <div className="flex items-center gap-2 sm:gap-3 text-sm">
        {/* User Account / Login */}
        <a
          href={summary?.isLoggedIn ? "/account" : "/login?redirect=/account"}
          className="btn-press flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs sm:text-sm font-medium text-ink transition hover:border-brand hover:text-brand"
        >
          <svg className="h-4 w-4 text-brand" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          <span>{summary?.isLoggedIn ? "پروفایل من" : "ورود"}</span>
        </a>

        {/* Cart Button with Instant Badge */}
        <a
          href="/cart"
          className="btn-press relative flex items-center gap-1.5 rounded-full bg-brand px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs transition hover:bg-brand-strong"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          <span className="hidden sm:inline">سبد خرید</span>
          {summary && summary.itemCount > 0 && (
            <span
              className={`tabular flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white shadow-xs ${
                isPopping ? "animate-pop-badge" : ""
              }`}
            >
              {summary.itemCount.toLocaleString("fa-IR")}
            </span>
          )}
        </a>

        {/* Mobile Menu Toggle Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="باز کردن منوی موبایل"
          className="btn-press md:hidden flex h-9 w-9 items-center justify-center rounded-md border border-line text-ink hover:text-brand"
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

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="absolute left-0 right-0 top-full z-40 mt-3 w-full rounded-xl border border-line bg-surface p-4 shadow-xl md:hidden">
          <form onSubmit={handleSearchSubmit} className="mb-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی رقم یا کد محموله..."
              className="w-full rounded-md border border-line bg-surface-sunken px-3 py-2 text-sm text-ink focus:border-brand focus:outline-none"
            />
          </form>
          <nav className="flex flex-col gap-2 text-sm">
            {[
              { href: "/", label: "انواع برنج" },
              { href: "/guides", label: "راهنمای مراحل خرید" },
              { href: "/support", label: "پشتیبانی و تماس" },
              { href: summary?.isLoggedIn ? "/account" : "/login?redirect=/account", label: summary?.isLoggedIn ? "🎫 پروفایل من" : "ورود به حساب کاربری" },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-md px-3 py-2 text-ink hover:bg-surface-sunken hover:text-brand"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}
