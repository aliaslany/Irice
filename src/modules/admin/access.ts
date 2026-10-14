import { DomainError } from "../../globals/errors";

export const ADMIN_ROLES = ["admin", "content", "orders", "finance"] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];
export interface AdminIdentity {
  id: string;
  name: string;
  role: AdminRole;
}
export type AdminAction = "list" | "show" | "create" | "edit" | "fulfill" | "verify" | "approve" | "reject";

const READ: readonly AdminAction[] = ["list", "show"];
const PERMISSIONS: Record<AdminRole, Record<string, readonly AdminAction[]>> = {
  admin: {
    dashboard: READ,
    varieties: [...READ, "create", "edit"],
    lots: READ,
    skus: READ,
    orders: [...READ, "fulfill"],
    payments: [...READ, "verify"],
    customers: READ,
    reviews: [...READ, "edit"],
    returns: [...READ, "approve", "reject"],
    users: [...READ, "create", "edit"],
    auditLogs: READ,
    certificates: [...READ, "create"],
  },
  content: {
    dashboard: READ,
    varieties: [...READ, "create", "edit"],
    lots: READ,
    skus: READ,
    reviews: [...READ, "edit"],
    certificates: [...READ, "create"],
  },
  orders: {
    dashboard: READ,
    orders: [...READ, "fulfill"],
    returns: [...READ, "approve", "reject"],
    customers: READ,
  },
  finance: {
    dashboard: READ,
    orders: READ,
    payments: [...READ, "verify"],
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
