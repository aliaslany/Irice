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

    {/* راهنمای ساختار کدگذاری محصول، محموله و کیسه‌ها */}
    <Card variant="outlined" sx={{ mt: 4, bgcolor: "background.paper", borderColor: "divider" }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5, color: "primary.main", display: "flex", alignItems: "center", gap: 1 }}>
          <span>🏷️</span> راهنمای استاندارد کدگذاری محموله‌ها و شناسنامه کیسه‌های برنج
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, lineHeight: 1.8 }}>
          در ساختار «از دست»، برنج یک کالای دارای سال و هویت است. برای حفظ اعتماد خریدار و شفافیت زنجیره تأمین، از سیستم ۳ سطحی <strong>رقم (Variety) ← محموله (Lot) ← بسته‌بندی (SKU)</strong> استفاده می‌شود:
        </Typography>

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: 2, mb: 3 }}>
          <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary", mb: 0.5 }}>
              ۱. رقم برنج (Variety)
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.7 }}>
              موجودیت محتوایی و بازاریابی (مانند <em>طارم هاشمی، دمسیاه، فجر</em>). این موجودیت خودش <strong>قیمت یا موجودی ندارد</strong>؛ چرا که قیمت و کیفیت به سال برداشت و کارخانه وابسته است.
            </Typography>
          </Box>

          <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "primary.dark", mb: 0.5 }}>
              ۲. محموله کارخانه (Lot) — واحد ردگیری
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.7 }}>
              یک پارت شالیکوبی مشخص از یک مزرعه و یک سال برداشت. <strong>قیمت هر کیلوگرم و موجودی انبار به گرم</strong> روی محموله ثبت می‌شود.
            </Typography>
          </Box>

          <Box sx={{ p: 2, bgcolor: "action.hover", borderRadius: 2, border: "1px solid", borderColor: "divider" }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary", mb: 0.5 }}>
              ۳. بسته‌بندی و کیسه (SKU)
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.7 }}>
              برش‌های وزنی ۱، ۵، ۱۰ و ۲۰ کیلوگرم از همان محموله. قیمت کیسه به طور خودکار از فرمول <code>وزن × قیمت محموله + هزینه گونی</code> محاسبه می‌شود.
            </Typography>
          </Box>
        </Box>

        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
          فرمول ساخت کد محموله (کد درج‌شده روی هر گونی و کیسه):
        </Typography>
        <Box sx={{ p: 2, bgcolor: "background.default", borderRadius: 1.5, border: "1px dashed", borderColor: "primary.main", mb: 2, direction: "ltr", textAlign: "left" }}>
          <Typography variant="body2" sx={{ fontFamily: "monospace", fontWeight: 700, color: "primary.main" }}>
            [کد رقم ۳ حرفی] - [سال برداشت شمسی] - [شماره نوبت پارت شالیکوبی]
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
            مثال: <strong>HSH-1405-07</strong> ← برنج طارم هاشمی (HSH)، سال برداشت ۱۴۰۵، پارت آسیاب نوبت ۰۷ کارخانه فریدونکنار
          </Typography>
        </Box>

        <Stack spacing={1} sx={{ mt: 2 }}>
          <Typography variant="caption" color="text.secondary">
            • <strong>کد QR روی کیسه:</strong> مشتری با اسکن QR روی هر کیسه به آدرس <code>/lot/[code]</code> رفته و شناسنامه دیجیتال، درصد شکستگی، خاستگاه و گواهی آزمایشگاه همان پارت را استعلام می‌کند.
          </Typography>
          <Typography variant="caption" color="text.secondary">
            • <strong>قانون خروج انبار (FEFO):</strong> هنگام ثبت سفارش، سیستم به صورت کاملاً خودکار قدیمی‌ترین سال برداشت فعال را تخصیص می‌دهد تا انبار همیشه تازه بماند.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  </Box>;
}
