"use client";

import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import TelegramIcon from "@mui/icons-material/Telegram";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import SendIcon from "@mui/icons-material/Send";
import SaveIcon from "@mui/icons-material/Save";
import { useNotify } from "react-admin";

interface TelegramSettingsState {
  telegramNotifyEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  telegramApiUrl: string;
  telegramNotifyOnNewOrder: boolean;
  telegramNotifyOnPaid: boolean;
  telegramNotifyOnReceiptUploaded: boolean;
  telegramNotifyOnReturnRequest: boolean;
  telegramNewOrderTemplate: string;
  telegramPaidTemplate: string;
  telegramReceiptTemplate: string;
  telegramReturnTemplate: string;
}

export function TelegramAdminSettings() {
  const notify = useNotify();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const [state, setState] = useState<TelegramSettingsState>({
    telegramNotifyEnabled: false,
    telegramBotToken: "",
    telegramChatId: "",
    telegramApiUrl: "",
    telegramNotifyOnNewOrder: true,
    telegramNotifyOnPaid: true,
    telegramNotifyOnReceiptUploaded: true,
    telegramNotifyOnReturnRequest: true,
    telegramNewOrderTemplate: "",
    telegramPaidTemplate: "",
    telegramReceiptTemplate: "",
    telegramReturnTemplate: "",
  });

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      try {
        const res = await fetch("/api/admin/settings/default");
        if (!res.ok) {
          throw new Error("خطا در دریافت تنظیمات سرور");
        }
        const json = await res.json();
        const data = json.data || {};
        if (active) {
          setState({
            telegramNotifyEnabled: Boolean(data.telegramNotifyEnabled),
            telegramBotToken: data.telegramBotToken || "",
            telegramChatId: data.telegramChatId || "",
            telegramApiUrl: data.telegramApiUrl || "",
            telegramNotifyOnNewOrder: data.telegramNotifyOnNewOrder !== false,
            telegramNotifyOnPaid: data.telegramNotifyOnPaid !== false,
            telegramNotifyOnReceiptUploaded: data.telegramNotifyOnReceiptUploaded !== false,
            telegramNotifyOnReturnRequest: data.telegramNotifyOnReturnRequest !== false,
            telegramNewOrderTemplate: data.telegramNewOrderTemplate || "",
            telegramPaidTemplate: data.telegramPaidTemplate || "",
            telegramReceiptTemplate: data.telegramReceiptTemplate || "",
            telegramReturnTemplate: data.telegramReturnTemplate || "",
          });
        }
      } catch (err) {
        notify("خطا در بارگذاری تنظیمات ربات تلگرام", { type: "error" });
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSettings();
    return () => {
      active = false;
    };
  }, [notify]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings/default", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegramNotifyEnabled: state.telegramNotifyEnabled,
          telegramBotToken: state.telegramBotToken.trim() || null,
          telegramChatId: state.telegramChatId.trim() || null,
          telegramApiUrl: state.telegramApiUrl.trim() || null,
          telegramNotifyOnNewOrder: state.telegramNotifyOnNewOrder,
          telegramNotifyOnPaid: state.telegramNotifyOnPaid,
          telegramNotifyOnReceiptUploaded: state.telegramNotifyOnReceiptUploaded,
          telegramNotifyOnReturnRequest: state.telegramNotifyOnReturnRequest,
          telegramNewOrderTemplate: state.telegramNewOrderTemplate,
          telegramPaidTemplate: state.telegramPaidTemplate,
          telegramReceiptTemplate: state.telegramReceiptTemplate,
          telegramReturnTemplate: state.telegramReturnTemplate,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.error?.message || errJson?.message || "خطا در ذخیره تنظیمات");
      }

      notify("تنظیمات ربات تلگرام مدیران با موفقیت ذخیره شد.", { type: "success" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(`خطا در ذخیره تنظیمات: ${msg}`, { type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleTestMessage = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/admin/settings/default/test_telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: state.telegramBotToken.trim() || undefined,
          chatId: state.telegramChatId.trim() || undefined,
          telegramApiUrl: state.telegramApiUrl.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        notify("پیام آزمایشی با موفقیت به ربات و چت تلگرام مدیران ارسال شد!", { type: "success" });
      } else {
        notify(data?.error?.message || data?.message || "خطا در ارسال پیام به تلگرام. لطفاً ابتدا تنظیمات را ذخیره نموده و توکن و چت‌آیدی را چک کنید.", { type: "error" });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(`خطا در ارتباط با سرور: ${msg}`, { type: "error" });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 300, gap: 2 }}>
        <CircularProgress size={32} />
        <Typography variant="body2" sx={{ color: "text.secondary" }}>در حال دریافت تنظیمات ربات تلگرام…</Typography>
      </Box>
    );
  }

  return (
    <Card sx={{ maxWidth: 900, mx: "auto", mt: 1, borderRadius: 3, boxShadow: "0 2px 10px rgba(0,0,0,0.06)" }}>
      <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
          <TelegramIcon sx={{ color: "#0284c7", fontSize: 32 }} />
          <div>
            <Typography variant="h6" sx={{ fontWeight: 800, color: "#0f172a" }}>
              تنظیمات ربات تلگرام و سیستم اعلان‌های مدیریت
            </Typography>
            <Typography variant="caption" sx={{ color: "#64748b" }}>
              ارسال پیام‌های آنی به چت یا کانال اختصاصی مدیران هنگام وقوع رویدادهای حساس فروشگاه
            </Typography>
          </div>
        </Box>

        <Alert severity="info" sx={{ mb: 3, borderRadius: 2 }}>
          این بخش برای اطلاع‌رسانی سریع به <strong>تیم مدیریت</strong> طراحی شده است و ربطی به شیوه‌های پرداخت ندارد. با فعال‌سازی آن، هر سفارش جدید، پرداخت موفق شاپرک، فیش واریزی کارت‌به‌کارت یا درخواست مرجوعی فوراً در تلگرام به اطلاع مدیران می‌رسد.
        </Alert>

        {/* سوییچ سراسری فعال‌سازی */}
        <Box sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: state.telegramNotifyEnabled ? "rgba(16, 185, 129, 0.08)" : "rgba(100, 116, 139, 0.06)", border: "1px solid", borderColor: state.telegramNotifyEnabled ? "rgba(16, 185, 129, 0.3)" : "rgba(100, 116, 139, 0.2)" }}>
          <FormControlLabel
            control={
              <Switch
                checked={state.telegramNotifyEnabled}
                onChange={(e) => setState((prev) => ({ ...prev, telegramNotifyEnabled: e.target.checked }))}
                color="success"
              />
            }
            label={
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: "0.95rem" }}>
                  {state.telegramNotifyEnabled ? "سیستم اعلان تلگرام مدیران: فعال" : "سیستم اعلان تلگرام مدیران: غیرفعال"}
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  در صورت فعال بودن، پیام‌های رویدادهای انتخاب‌شده به شناسه تلگرام مشخص‌شده ارسال می‌شوند.
                </Typography>
              </Box>
            }
          />
        </Box>

        {/* فیلدهای توکن و چت آی دی */}
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: "#1e3a8a" }}>
          مشخصات اتصال به API تلگرام
        </Typography>
        <Grid container spacing={2} sx={{ mb: 2 }}>
          <Grid size={{ xs: 12, sm: 7 }}>
            <TextField
              fullWidth
              label="توکن ربات تلگرام (Bot Token)"
              helperText="توکن ارائه‌شده توسط @BotFather (مثال: 123456789:ABCdefGhIklMNop...)"
              value={state.telegramBotToken}
              onChange={(e) => setState((prev) => ({ ...prev, telegramBotToken: e.target.value }))}
              slotProps={{ htmlInput: { dir: "ltr" } }}
              size="small"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 5 }}>
            <TextField
              fullWidth
              label="شناسه چت یا کانال مدیران (Chat ID)"
              helperText="شناسه عددی کاربری (مثلاً 987654321) یا آیدی کانال با @ (مثلاً @irice_orders)"
              value={state.telegramChatId}
              onChange={(e) => setState((prev) => ({ ...prev, telegramChatId: e.target.value }))}
              slotProps={{ htmlInput: { dir: "ltr" } }}
              size="small"
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              fullWidth
              label="آدرس پروکسی معکوس تلگرام (Telegram API Base URL) - اختیاری مخصوص سرور ایران"
              placeholder="https://api.telegram.org یا آدرس Cloudflare Worker"
              helperText="در صورتی که سرور در داخل ایران باشد و api.telegram.org مسدود باشد، می‌توانید آدرس یک ورکر کلودفلر یا Reverse Proxy (مثلاً https://tg.example.workers.dev) را در اینجا وارد نمایید. در صورت خالی بودن، به طور پیش‌فرض https://api.telegram.org استفاده می‌شود."
              value={state.telegramApiUrl}
              onChange={(e) => setState((prev) => ({ ...prev, telegramApiUrl: e.target.value }))}
              slotProps={{ htmlInput: { dir: "ltr" } }}
              size="small"
            />
          </Grid>
        </Grid>

        {/* دکمه تست تلگرام */}
        <Box sx={{ mt: 1, mb: 3, p: 2, borderRadius: 2, bgcolor: "rgba(2, 132, 199, 0.05)", border: "1px dashed #0284c7" }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
            <div>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#0369a1" }}>
                تست آنلاین صحت اتصال ربات
              </Typography>
              <Typography variant="caption" sx={{ color: "#475569" }}>
                پس از ذخیره توکن و چت‌آیدی، با کلیک بر روی دکمه مقابل یک پیام تستی فوری به تلگرام شما ارسال می‌شود.
              </Typography>
            </div>
            <Button
              variant="contained"
              onClick={handleTestMessage}
              disabled={testing || !state.telegramBotToken || !state.telegramChatId}
              startIcon={<SendIcon />}
              sx={{
                bgcolor: "#0284c7",
                "&:hover": { bgcolor: "#0369a1" },
                borderRadius: 2,
                px: 2.5,
                fontWeight: 700,
                fontSize: "0.825rem",
              }}
            >
              {testing ? "در حال ارسال پیام تست…" : "ارسال پیام تست به تلگرام"}
            </Button>
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        {/* رویدادهای فعال */}
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5, color: "#1e3a8a", display: "flex", alignItems: "center", gap: 1 }}>
          <NotificationsActiveIcon sx={{ fontSize: 18 }} />
          رویدادهای مشمول ارسال نوتیفیکیشن به مدیران
        </Typography>
        <Grid container spacing={1.5} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={state.telegramNotifyOnNewOrder}
                  onChange={(e) => setState((prev) => ({ ...prev, telegramNotifyOnNewOrder: e.target.checked }))}
                  size="small"
                />
              }
              label={<Typography variant="body2">📦 ثبت سفارش جدید مشتری</Typography>}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={state.telegramNotifyOnPaid}
                  onChange={(e) => setState((prev) => ({ ...prev, telegramNotifyOnPaid: e.target.checked }))}
                  size="small"
                />
              }
              label={<Typography variant="body2">💳 پرداخت موفق اینترنتی سفارش</Typography>}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={state.telegramNotifyOnReceiptUploaded}
                  onChange={(e) => setState((prev) => ({ ...prev, telegramNotifyOnReceiptUploaded: e.target.checked }))}
                  size="small"
                />
              }
              label={<Typography variant="body2">📄 بارگذاری فیش کارت‌به‌کارت توسط مشتری</Typography>}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormControlLabel
              control={
                <Switch
                  checked={state.telegramNotifyOnReturnRequest}
                  onChange={(e) => setState((prev) => ({ ...prev, telegramNotifyOnReturnRequest: e.target.checked }))}
                  size="small"
                />
              }
              label={<Typography variant="body2">⚠️ ثبت درخواست مرجوعی کالا</Typography>}
            />
          </Grid>
        </Grid>

        <Divider sx={{ my: 3 }} />

        {/* قالب‌های متنی پیام */}
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5, color: "#1e3a8a" }}>
          قالب‌های متنی پیام تلگرام (Templates)
        </Typography>
        <Typography variant="caption" sx={{ color: "#64748b", mb: 2, display: "block" }}>
          متغیرهای قابل جایگذاری در متن پیام: <code>{"{orderNumber}"}</code>, <code>{"{customerName}"}</code>, <code>{"{mobile}"}</code>, <code>{"{totalAmount}"}</code>, <code>{"{paymentMethod}"}</code>, <code>{"{shippingMethod}"}</code>, <code>{"{destination}"}</code>, <code>{"{refId}"}</code>, <code>{"{trackingCode}"}</code>, <code>{"{cardLastFour}"}</code>, <code>{"{receiptNote}"}</code>, <code>{"{reason}"}</code>, <code>{"{date}"}</code>
        </Typography>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, mb: 4 }}>
          <TextField
            fullWidth
            multiline
            minRows={4}
            label="قالب پیام ثبت سفارش جدید"
            value={state.telegramNewOrderTemplate}
            onChange={(e) => setState((prev) => ({ ...prev, telegramNewOrderTemplate: e.target.value }))}
            size="small"
          />
          <TextField
            fullWidth
            multiline
            minRows={3}
            label="قالب پیام پرداخت موفق اینترنتی"
            value={state.telegramPaidTemplate}
            onChange={(e) => setState((prev) => ({ ...prev, telegramPaidTemplate: e.target.value }))}
            size="small"
          />
          <TextField
            fullWidth
            multiline
            minRows={4}
            label="قالب پیام ثبت فیش کارت‌به‌کارت"
            value={state.telegramReceiptTemplate}
            onChange={(e) => setState((prev) => ({ ...prev, telegramReceiptTemplate: e.target.value }))}
            size="small"
          />
          <TextField
            fullWidth
            multiline
            minRows={3}
            label="قالب پیام درخواست مرجوعی کالا"
            value={state.telegramReturnTemplate}
            onChange={(e) => setState((prev) => ({ ...prev, telegramReturnTemplate: e.target.value }))}
            size="small"
          />
        </Box>

        {/* دکمه ذخیره تنظیمات */}
        <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
          <Button
            variant="contained"
            color="primary"
            onClick={handleSave}
            disabled={saving}
            startIcon={<SaveIcon />}
            sx={{
              borderRadius: 2,
              px: 4,
              py: 1,
              fontWeight: 800,
              fontSize: "0.95rem",
              backgroundColor: "#274f24",
              "&:hover": { backgroundColor: "#1b3819" },
            }}
          >
            {saving ? "در حال ذخیره تنظیمات…" : "ذخیره تنظیمات ربات تلگرام"}
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}
