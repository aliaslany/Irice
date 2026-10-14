"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, Typography } from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { Title, useDataProvider, usePermissions } from "react-admin";
import { formatToman, roleChoices } from "./fields";
import type { AdminDataProvider } from "./providers";

interface Metric {
  key: string;
  label: string;
  hint: string;
  resource: string;
  filter?: Record<string, unknown>;
  money?: boolean;
}

const metrics: Metric[] = [
  { key: "revenueTodayRial", label: "فروش پرداخت‌شده امروز", hint: "پرداخت واقعی زرین‌پال؛ روز جاری به وقت تهران", resource: "orders", money: true },
  { key: "paidOrdersToday", label: "سفارش‌های پرداخت‌شده امروز", hint: "سفارش‌های پرداخت‌شده یا تکمیل‌شده", resource: "orders" },
  { key: "pendingFulfillment", label: "سفارش‌های منتظر تکمیل", hint: "پرداخت شده و آماده پیگیری تحویل", resource: "orders", filter: { status: "paid" } },
  { key: "pendingPayments", label: "پرداخت‌های در انتظار بررسی", hint: "تراکنش‌های واقعی زرین‌پال", resource: "payments", filter: { status: "pending", provider: "zarinpal" } },
  { key: "failedPayments", label: "پرداخت‌های ناموفق", hint: "تراکنش‌های واقعی زرین‌پال", resource: "payments", filter: { status: "failed", provider: "zarinpal" } },
  { key: "openReturns", label: "مرجوعی‌های منتظر رسیدگی", hint: "درخواست‌های جدید مشتریان", resource: "returns", filter: { status: "requested" } },
  { key: "activeLots", label: "محموله‌های فعال", hint: "محموله‌های عرضه‌شده در فروشگاه", resource: "lots", filter: { status: "active" } },
  { key: "lowInventoryLots", label: "محموله‌های کم‌موجودی", hint: "موجودی قابل فروش کمتر از ۱۰ کیلوگرم؛ فهرست محموله‌های فعال را بررسی کنید", resource: "lots", filter: { status: "active" } },
  { key: "unpublishedVarieties", label: "محصولات منتشرنشده", hint: "محتوای آماده بررسی یا تکمیل", resource: "varieties", filter: { isPublished: false } },
  { key: "unpublishedReviews", label: "نظرات منتشرنشده", hint: "نظرات مشتریان برای بررسی انتشار", resource: "reviews", filter: { isPublished: false } },
  { key: "totalCustomers", label: "مشتریان ثبت‌شده", hint: "حساب‌های مشتریان فروشگاه", resource: "customers" },
];

function resourceHref(metric: Metric): string {
  return `#/${metric.resource}${metric.filter ? `?${new URLSearchParams({ filter: JSON.stringify(metric.filter) })}` : ""}`;
}

export function AdminDashboard() {
  const dataProvider = useDataProvider<AdminDataProvider>();
  const { permissions } = usePermissions<string>();
  const [data, setData] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      const result = await dataProvider.getDashboard(signal);
      if (!signal?.aborted) setData(result.data);
    } catch (caught) {
      if (!signal?.aborted) setError(caught instanceof Error ? caught.message : "دریافت آمار انجام نشد.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }, [dataProvider]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const roleLabel = roleChoices.find((role) => role.id === permissions)?.name;

  return <Box sx={{ py: 2 }}>
    <Title title="داشبورد مدیریت" />
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 3, justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" } }}>
      <Box>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>نمای کلی فروشگاه</Typography>
        <Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>
          {roleLabel ? `دسترسی شما: ${roleLabel} · ` : ""}برای بررسی جزئیات، فهرست هر بخش را باز کنید.
        </Typography>
      </Box>
      <Button variant="outlined" startIcon={<RefreshIcon />} disabled={busy} onClick={() => void load()}>تازه‌سازی آمار</Button>
    </Stack>
    {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
    {busy && <Stack direction="row" spacing={2} role="status" sx={{ my: 3, alignItems: "center" }}>
      <CircularProgress size={24} /><Typography>در حال دریافت آمار…</Typography>
    </Stack>}
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
      {metrics.filter((metric) => Object.hasOwn(data, metric.key)).map((metric) => <Card key={metric.key} variant="outlined">
        <CardContent sx={{ display: "flex", flexDirection: "column", height: "100%", gap: 1 }}>
          <Typography color="text.secondary" variant="body2">{metric.label}</Typography>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>{metric.money ? formatToman(data[metric.key]) : new Intl.NumberFormat("fa-IR").format(data[metric.key] ?? 0)}</Typography>
          <Typography color="text.secondary" variant="caption" sx={{ flex: 1 }}>{metric.hint}</Typography>
          <Button href={resourceHref(metric)} size="small" sx={{ alignSelf: "flex-start" }}>مشاهده فهرست</Button>
        </CardContent>
      </Card>)}
    </Box>
    {!busy && !error && Object.keys(data).length === 0 && <Alert severity="info">آماری برای سطح دسترسی شما موجود نیست.</Alert>}
  </Box>;
}
