/** Navigation shared by the existing operational pages. */
import { adminLogoutAction } from "../_actions/admin-actions";
import { getAdminIdentity } from "../lib/admin";
import { canAdmin } from "../../modules/admin/access";

export async function AdminNav({ active }: { active: "returns" | "certificates" | "orders" }) {
  const identity = await getAdminIdentity();
  const links: { href: string; key: typeof active; label: string }[] = [
    { href: "/admin/returns", key: "returns", label: "مرجوعی‌ها" },
    { href: "/admin/certificates", key: "certificates", label: "گواهی‌ها" },
    { href: "/admin/orders", key: "orders", label: "سفارش‌ها" },
  ];

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
      <nav className="flex gap-4 text-sm">
        <a href="/admin/console" className="text-muted hover:text-ink">پنل مدیریت</a>
        <a href="/admin/mail" className="text-muted hover:text-ink">ایمیل سازمانی</a>
        {links.filter((link) => identity && canAdmin(identity.role, link.key, link.key === "certificates" ? "create" : "list"))
          .map((link) => (
          <a
            key={link.key}
            href={link.key !== "certificates" && identity?.role !== "admin" ? `/admin/console#/${link.key}` : link.href}
            className={link.key === active ? "font-semibold text-brand-strong" : "text-muted hover:text-ink"}
          >
            {link.label}
          </a>
        ))}
      </nav>
      <form action={adminLogoutAction}>
        <button type="submit" className="text-sm text-muted hover:text-danger">
          خروج
        </button>
      </form>
    </div>
  );
}
