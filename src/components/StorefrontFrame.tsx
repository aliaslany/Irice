"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Give the management console its own full-width workspace. */
export function StorefrontFrame({ header, footer, children }: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  if (pathname === "/admin/console" || pathname.startsWith("/admin/console/")) {
    return <main>{children}</main>;
  }
  return (
    <div className="storefront-shell">
      {header}
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      {footer}
    </div>
  );
}
