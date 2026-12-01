import { DomainError } from "../../globals/errors";

export const ADMIN_ROLES = ["admin", "content", "orders", "finance"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export interface AdminIdentity {
  id: string;
  name: string;
  role: AdminRole;
}
export type AdminAction = "list" | "show" | "create" | "edit" | "delete" | "fulfill" | "verify" | "approve" | "reject";

const READ: readonly AdminAction[] = ["list", "show"];
const PERMISSIONS: Record<AdminRole, Record<string, readonly AdminAction[]>> = {
  admin: {
    dashboard: READ,
    mail: [...READ, "create", "edit", "delete"],
    varieties: [...READ, "create", "edit", "delete"],
    lots: [...READ, "create", "edit", "delete"],
    skus: [...READ, "create", "edit", "delete"],
    orders: [...READ, "create", "edit", "delete", "fulfill"],
    wholesale_inquiries: [...READ, "edit", "delete"],
    payments: [...READ, "create", "edit", "delete", "verify"],
    customers: [...READ, "create", "edit", "delete"],
    reviews: [...READ, "create", "edit", "delete"],
    returns: [...READ, "create", "edit", "delete", "approve", "reject"],
    users: [...READ, "create", "edit", "delete"],
    auditLogs: READ,
    certificates: [...READ, "create"],
    home_gallery: [...READ, "create", "edit", "delete"],
    packaging_options: [...READ, "create", "edit", "delete"],
    product_badges: [...READ, "create", "edit", "delete"],
    coupons: [...READ, "create", "edit", "delete"],
    pickup_locations: [...READ, "create", "edit", "delete"],
    guides: [...READ, "create", "edit", "delete"],
    shipping_methods: [...READ, "create", "edit", "delete"],
    shipping_zones: [...READ, "create", "edit", "delete"],
    bank_accounts: [...READ, "create", "edit", "delete"],
    settings: [...READ, "create", "edit"],
  },
  content: {
    dashboard: READ,
    mail: [...READ, "create", "edit", "delete"],
    varieties: [...READ, "create", "edit"],
    lots: [...READ, "create", "edit"],
    skus: [...READ, "create", "edit"],
    reviews: [...READ, "create", "edit"],
    certificates: [...READ, "create"],
    home_gallery: [...READ, "create", "edit", "delete"],
    packaging_options: [...READ, "create", "edit"],
    product_badges: [...READ, "create", "edit", "delete"],
    pickup_locations: [...READ, "create", "edit"],
    guides: [...READ, "create", "edit", "delete"],
  },
  orders: {
    dashboard: READ,
    mail: [...READ, "create", "edit", "delete"],
    orders: [...READ, "create", "edit", "fulfill"],
    wholesale_inquiries: [...READ, "edit"],
    returns: [...READ, "create", "edit", "approve", "reject"],
    customers: [...READ, "create", "edit"],
    skus: READ,
    pickup_locations: [...READ, "create", "edit"],
    coupons: [...READ, "create", "edit"],
    shipping_methods: [...READ, "create", "edit"],
    shipping_zones: [...READ, "create", "edit"],
  },
  finance: {
    dashboard: READ,
    mail: [...READ, "create", "edit", "delete"],
    orders: [...READ, "create", "edit"],
    payments: [...READ, "create", "edit", "verify"],
    customers: READ,
    skus: READ,
    shipping_methods: READ,
    coupons: [...READ, "create", "edit"],
  },
};

/** Deny unknown resources/actions, including for an administrator. */
export function canAdmin(role: AdminRole, resource: string, action: AdminAction): boolean {
  if (!Object.prototype.hasOwnProperty.call(PERMISSIONS, role)) return false;
  const resources = PERMISSIONS[role];
  if (!Object.prototype.hasOwnProperty.call(resources, resource)) return false;
  return resources[resource]?.includes(action) ?? false;
}

export function assertAdminPermission(identity: AdminIdentity, resource: string, action: AdminAction): void {
  if (!canAdmin(identity.role, resource, action)) throw new DomainError("FORBIDDEN");
}
