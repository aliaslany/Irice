"use client";

import type { ReactNode } from "react";
import { Chip, Typography, useMediaQuery } from "@mui/material";
import { Datagrid, FunctionField, SimpleList, type RaRecord } from "react-admin";

export const statusNames: Record<string, string> = {
  pending_payment: "منتظر پرداخت", paid: "پرداخت‌شده", payment_failed: "پرداخت ناموفق",
  fulfilled: "ارسال‌شده", cancelled: "لغوشده", returned: "مرجوع‌شده",
  pending: "در انتظار بررسی", failed: "ناموفق", incoming: "در راه", active: "فعال",
  depleted: "تمام‌شده", quarantined: "قرنطینه", archived: "بایگانی",
  requested: "درخواست جدید", approved: "پذیرفته‌شده", rejected: "ردشده", completed: "تکمیل‌شده",
};

export const choices = (values: string[]) => values.map((id) => ({ id, name: statusNames[id] ?? id }));
export const orderStatuses = choices(["pending_payment", "paid", "payment_failed", "fulfilled", "cancelled", "returned"]);
export const paymentStatuses = choices(["pending", "paid", "failed"]);
export const returnStatuses = choices(["requested", "approved", "rejected", "completed"]);
export const lotStatuses = choices(["incoming", "active", "depleted", "quarantined", "archived"]);
export const roleChoices = [
  { id: "admin", name: "مدیر اصلی" }, { id: "content", name: "مدیر محتوا" },
  { id: "orders", name: "مسئول سفارش‌ها" }, { id: "finance", name: "مسئول مالی" },
];
export const grainChoices = [
  { id: "long", name: "دانه‌بلند" },
  { id: "medium", name: "دانه‌متوسط" },
  { id: "short", name: "دانه‌کوتاه" },
  { id: "nim_daneh", name: "نیم‌دانه" },
  { id: "laasheh", name: "لاشه" },
  { id: "sar_laasheh", name: "سرلاشه" },
  { id: "makhloot", name: "مخلوط (برای الک کارخانه‌ای و سورت‌نشده)" },
];

export const cropCycleChoices = [
  { id: "first", name: "کشت اول" },
  { id: "ratoon", name: "کشت دوم (راتون / دونوج)" },
  { id: "single", name: "تک‌کشت" },
  { id: "days_120", name: "کشت ۱۲۰ روزه" },
];

export function formatDate(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

export function formatToman(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const rial = Number(value);
  return Number.isFinite(rial)
    ? `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0, useGrouping: true }).format(Math.round(rial / 10))} تومان`
    : "—";
}

export function formatKg(value: unknown): string {
  if (value === null || value === undefined) return "—";
  return `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 3 }).format(Number(value) / 1_000)} کیلوگرم`;
}

export function PersianDateField({ source, label, sortable = true }: { source: string; label: string; sortable?: boolean }) {
  return <FunctionField source={source} label={label} sortable={sortable} render={(record) => formatDate(record[source])} />;
}

export function TomanField({ source, label, sortable = true }: { source: string; label: string; sortable?: boolean }) {
  return <FunctionField source={source} label={label} sortable={sortable} render={(record) => formatToman(record[source])} />;
}

export function WeightField({ source, label }: { source: string; label: string }) {
  return <FunctionField source={source} label={label} render={(record) => formatKg(record[source])} />;
}

export function StatusField({ source = "status", label = "وضعیت" }: { source?: string; label?: string }) {
  return <FunctionField source={source} label={label} render={(record) => {
    const status = String(record[source] ?? "");
    const color = ["paid", "fulfilled", "completed", "active"].includes(status) ? "success"
      : ["failed", "payment_failed", "rejected", "quarantined"].includes(status) ? "error"
        : ["pending", "pending_payment", "requested"].includes(status) ? "warning" : "default";
    const label = status === "fulfilled" && record.fulfilledAt ? "تحویل‌شده به مشتری" : statusNames[status] ?? status;
    return <Chip label={label} color={color} size="small" variant="outlined" />;
  }} />;
}

export const recordStatusChoices = [
  { id: "false", name: "جاری (حذف‌نشده)" },
  { id: "true", name: "حذف‌شده‌ها (سطل زباله)" },
  { id: "all", name: "همه رکوردها" },
];

export function DeletedStatusField({ label = "حذف" }: { label?: string }) {
  return <FunctionField label={label} render={(record) => {
    if (!record?.deletedAt) return null;
    return <Chip label="حذف‌شده" color="error" size="small" sx={{ fontWeight: 700, bgcolor: "#ffebee", color: "#c62828", border: "1px solid #ef9a9a" }} />;
  }} />;
}

export function JsonField({ source, label }: { source: string; label: string }) {
  return <FunctionField source={source} label={label} render={(record) => <Typography
    component="pre" variant="body2" dir="ltr"
    sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", bgcolor: "action.hover", p: 2, borderRadius: 1 }}
  >{JSON.stringify(record[source] ?? {}, null, 2)}</Typography>} />;
}

/** Cards on narrow screens; the desktop table does not hide operational fields. */
export function ResponsiveRows({ children, primary, secondary, rowClick = "show" }: {
  children: ReactNode;
  primary: (record: RaRecord) => ReactNode;
  secondary: (record: RaRecord) => ReactNode;
  rowClick?: "show" | "edit";
}) {
  const compact = useMediaQuery("(max-width: 600px)");
  if (compact) return <SimpleList primaryText={primary} secondaryText={secondary} linkType={rowClick} />;
  return <Datagrid bulkActionButtons={false} rowClick={rowClick} sx={{ "& .RaDatagrid-table": { minWidth: 650 } }}>
    {children}
  </Datagrid>;
}
