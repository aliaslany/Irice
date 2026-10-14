"use client";

/**
 * The personalised half of the header: cart count and login/account link.
 * Client-fetched from /api/cart-summary so the page shell around it (and
 * every route sharing this layout) can stay statically rendered — see the
 * comment on that route for why cookies() can never be read in the layout
 * itself.
 *
 * Refetches on every route change, which covers the realistic flow (add an
 * item, then navigate to the cart or checkout); an add-to-cart click that
 * stays on the same product page won't bump the badge until the next
 * navigation. A documented trade-off, not an oversight.
 */
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

interface CartSummary {
  itemCount: number;
  isLoggedIn: boolean;
}

export function HeaderClient() {
  const pathname = usePathname();
  const [summary, setSummary] = useState<CartSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/cart-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CartSummary | null) => {
        if (!cancelled && data) setSummary(data);
      })
      .catch(() => {
        /* silently keep the previous state — this is a convenience badge, not critical UI */
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm sm:w-auto sm:justify-end">
      <nav aria-label="منوی اصلی" className="flex shrink-0 items-center gap-4 whitespace-nowrap">
        {[
          { href: "/guides", label: "راهنما" },
          { href: "/support", label: "پشتیبانی" },
        ].map(({ href, label }) => (
          <a
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={`hover:underline ${pathname === href || pathname.startsWith(`${href}/`) ? "font-semibold text-brand-strong underline underline-offset-4" : "text-brand"}`}
          >
            {label}
          </a>
        ))}
      </nav>
      <div className="flex shrink-0 items-center gap-4 whitespace-nowrap">
        <a href={summary?.isLoggedIn ? "/account" : "/checkout"} className="text-brand hover:underline">
          {summary?.isLoggedIn ? "🎫 پروفایل من" : "ورود"}
        </a>
        <a href="/cart" className="flex items-center gap-1 text-brand hover:underline">
          🛒 سبد خرید
          {summary && summary.itemCount > 0 && (
            <span className="tabular rounded-full bg-brand px-2 py-0.5 text-xs text-white">
              {summary.itemCount.toLocaleString("fa-IR")}
            </span>
          )}
        </a>
      </div>
    </div>
  );
}
