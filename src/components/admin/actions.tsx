"use client";

import { useState } from "react";
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Stack, TextField,
} from "@mui/material";
import PrintIcon from "@mui/icons-material/Print";
import { useDataProvider, useGetList, useNotify, usePermissions, useRecordContext, useRefresh, useResourceContext } from "react-admin";
import { apiRequest } from "./providers";

function ConfirmAction({ label, resource, action, message, success, note, requireGoods, reconcileDigipay, color = "primary" }: {
  label: string; resource: string; action: string; message: string; success: string;
  note?: "optional" | "required"; requireGoods?: boolean; reconcileDigipay?: boolean; color?: "primary" | "error";
}) {
  const record = useRecordContext();
  const refresh = useRefresh();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");
  const [goodsConfirmed, setGoodsConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [digipayTrackingCode, setDigipayTrackingCode] = useState("");
  const [digipayType, setDigipayType] = useState("");
  if (!record) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/admin/${resource}/${encodeURIComponent(record.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(reconcileDigipay ? { trackingCode: digipayTrackingCode.trim(), type: digipayType }
          : note ? { resolutionNote: resolutionNote.trim() } : {}),
      });
      setOpen(false);
      setResolutionNote("");
      setGoodsConfirmed(false);
      setDigipayTrackingCode("");
      setDigipayType("");
      notify(success, { type: "success" });
      refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "انجام عملیات ممکن نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  };

  return <>
    <Button variant="outlined" color={color} onClick={() => { setError(""); setOpen(true); }}>{label}</Button>
    <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" dir="rtl">
      <DialogTitle>{label}</DialogTitle>
      <DialogContent>
        <DialogContentText>{message}</DialogContentText>
        {reconcileDigipay && <>
          <TextField label="شماره پیگیری واقعی دیجی‌پی" autoFocus fullWidth margin="normal" value={digipayTrackingCode}
            onChange={(event) => setDigipayTrackingCode(event.target.value)} disabled={busy}
            helperText="شماره پیگیری همین خرید را از گزارش دیجی‌پی وارد کنید."
            slotProps={{ htmlInput: { maxLength: 64, dir: "ltr" } }} />
          <FormControl fullWidth margin="normal" disabled={busy}>
            <InputLabel id="digipay-reconcile-type-label">نوع پرداخت طبق گزارش دیجی‌پی</InputLabel>
            <Select labelId="digipay-reconcile-type-label" value={digipayType} label="نوع پرداخت طبق گزارش دیجی‌پی"
              onChange={(event) => setDigipayType(event.target.value)}>
              <MenuItem value="0">پرداخت اینترنتی — IPG (۰)</MenuItem>
              <MenuItem value="11">کیف پول — WALLET (۱۱)</MenuItem>
              <MenuItem value="5">اعتباری — CREDIT (۵)</MenuItem>
              <MenuItem value="13">خرید اعتباری — BNPL (۱۳)</MenuItem>
              <MenuItem value="24">کارت اعتباری — CREDIT-CARD (۲۴)</MenuItem>
            </Select>
          </FormControl>
          <Alert severity="info" sx={{ mt: 2 }}>تأیید فقط پس از پاسخ معتبر دیجی‌پی و تطبیق مبلغ و شناسه سفارش انجام می‌شود. اگر نوع پرداخت را نمی‌دانید، ابتدا گزارش تراکنش را بررسی کنید.</Alert>
        </>}
        {note && <TextField label={note === "required" ? "توضیح تصمیم (الزامی)" : "توضیح تصمیم"}
          autoFocus fullWidth multiline minRows={3} margin="normal" value={resolutionNote}
          onChange={(event) => setResolutionNote(event.target.value)} disabled={busy}
          slotProps={{ htmlInput: { maxLength: 2000 } }} />}
        {requireGoods && <FormControlLabel
          control={<Checkbox checked={goodsConfirmed} onChange={(_, value) => setGoodsConfirmed(value)} disabled={busy} />}
          label="کالا دریافت و امکان بازگشت آن به موجودی تأیید شده است." />}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
        <Button variant="contained" color={color} onClick={submit}
          disabled={busy || (note === "required" && !resolutionNote.trim()) || (requireGoods && !goodsConfirmed)
            || (reconcileDigipay && (!digipayTrackingCode.trim() || !digipayType))}>
          {busy ? "در حال انجام…" : "تأیید و ثبت"}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

function FulfillOrderAction() {
  const record = useRecordContext();
  const refresh = useRefresh();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trackingCode, setTrackingCode] = useState(record?.shippingTrackingCode ?? "");
  const [shippingMethod, setShippingMethod] = useState(record?.shippingMethod ?? "");
  const { data: shippingMethods = [], isPending: methodsPending, error: methodsError } = useGetList("shipping_methods", {
    pagination: { page: 1, perPage: 100 }, sort: { field: "sortOrder", order: "ASC" }, filter: { isActive: true },
  });
  const [error, setError] = useState("");

  if (!record) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/admin/orders/${encodeURIComponent(record.id)}/fulfill`, {
        method: "POST",
        body: JSON.stringify({
          shippingTrackingCode: trackingCode.trim() || undefined,
          shippingMethod: shippingMethod || undefined,
        }),
      });
      setOpen(false);
      notify("تکمیل و ارسال سفارش ثبت شد و پیامک برای خریدار ارسال گردید.", { type: "success" });
      refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "خطا در ثبت ارسال سفارش.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="contained" color="success" onClick={() => { setError(""); setOpen(true); }}>
        ثبت تکمیل و ارسال مرسوله
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" dir="rtl">
        <DialogTitle>ثبت تکمیل و ارسال سفارش</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            با ثبت ارسال، سفارش «ارسال‌شده» می‌شود و پیامک رهگیری برای گیرنده ({record.shipRecipientName} - {record.shipRecipientMobile}) فرستاده می‌شود. تحویل به مشتری را پس از دریافت، جداگانه تأیید کنید.
          </DialogContentText>
          <FormControl fullWidth margin="normal">
            <InputLabel id="shipping-method-label">روش ارسال</InputLabel>
            <Select
              labelId="shipping-method-label"
              value={shippingMethod}
              label="روش ارسال"
              onChange={(e) => setShippingMethod(e.target.value)}
              disabled={busy}
            >
              {shippingMethod && !shippingMethods.some((method) => method.code === shippingMethod) && <MenuItem value={shippingMethod}>{shippingMethod} (روش ثبت‌شدهٔ سفارش)</MenuItem>}
              {shippingMethods.map((method) => <MenuItem key={method.id} value={method.code}>{method.titleFa}</MenuItem>)}
            </Select>
          </FormControl>
          <TextField
            label="کد رهگیری مرسوله پستی / بارنامه / تیپاکس"
            placeholder="مثال: 243050123400019283746501"
            fullWidth
            margin="normal"
            value={trackingCode}
            onChange={(e) => setTrackingCode(e.target.value)}
            disabled={busy}
            slotProps={{ htmlInput: { dir: "ltr" } }}
          />
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          {methodsError && <Alert severity="error">دریافت روش‌های ارسال ممکن نشد. دوباره تلاش کنید.</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
          <Button variant="contained" color="success" onClick={submit} disabled={busy || methodsPending || Boolean(methodsError) || !shippingMethod}>
            {busy ? "در حال ثبت و ارسال پیامک…" : "تأیید و ارسال پیامک به خریدار"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

function ResendOrderSmsAction() {
  const record = useRecordContext();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(
    record?.status === "fulfilled" ? "shipped" : record?.status === "paid" ? "paid" : "placed"
  );
  const [reason, setReason] = useState("نقص در آدرس یا نیاز به هماهنگی");
  const [error, setError] = useState("");

  if (!record) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/admin/orders/${encodeURIComponent(record.id)}/resend_sms`, {
        method: "POST",
        body: JSON.stringify({
          stage,
          reason: stage === "suspended" ? reason : undefined,
        }),
      });
      setOpen(false);
      notify("پیامک اطلاع‌رسانی با موفقیت برای خریدار ارسال شد.", { type: "success" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "خطا در ارسال پیامک.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="outlined" color="info" onClick={() => { setError(""); setOpen(true); }}>
        ارسال مجدد پیامک به خریدار
      </Button>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm" dir="rtl">
        <DialogTitle>ارسال پیامک اطلاع‌رسانی سفارش</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            پیامک به شماره <strong>{record.shipRecipientMobile}</strong> ({record.shipRecipientName}) ارسال خواهد شد. نوع پیامک مورد نظر را انتخاب نمایید:
          </DialogContentText>
          <FormControl fullWidth margin="normal">
            <InputLabel id="sms-stage-label">مرحله پیامک</InputLabel>
            <Select
              labelId="sms-stage-label"
              value={stage}
              label="مرحله پیامک"
              onChange={(e) => setStage(e.target.value)}
              disabled={busy}
            >
              <MenuItem value="placed">ثبت اولیه سفارش (Order Placed)</MenuItem>
              <MenuItem value="paid">تأیید سفارش و پرداخت موفق (Order Paid)</MenuItem>
              <MenuItem value="shipped">ارسال محموله و کد رهگیری (Order Shipped)</MenuItem>
              <MenuItem value="cancelled">لغو سفارش (Order Cancelled)</MenuItem>
              <MenuItem value="suspended">تعلیق سفارش (Order Suspended)</MenuItem>
            </Select>
          </FormControl>
          {stage === "suspended" && (
            <TextField
              fullWidth
              margin="normal"
              label="علت تعلیق سفارش"
              placeholder="مثال: نقص در اطلاعات یا نیاز به هماهنگی"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={busy}
              helperText="این متن به عنوان علت تعلیق در الگوی پیامک جایگذاری می‌شود."
            />
          )}
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>انصراف</Button>
          <Button variant="contained" color="info" onClick={submit} disabled={busy}>
            {busy ? "در حال ارسال پیامک…" : "ارسال پیامک"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export function OrderOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record || !["admin", "orders"].includes(permissions ?? "")) return null;

  return (
    <Stack direction="row" spacing={2} sx={{ p: 2, flexWrap: "wrap", gap: 1 }}>
      <Button
        variant="outlined"
        color="info"
        href={`/orders/${encodeURIComponent(record.id)}/invoice`}
        target="_blank"
        rel="noopener noreferrer"
        startIcon={<PrintIcon />}
      >
        چاپ فاکتور فروش
      </Button>
      {record.status === "paid" && <FulfillOrderAction />}
      {record.status === "fulfilled" && !record.fulfilledAt && <ConfirmAction
        label="تأیید تحویل به مشتری" resource="orders" action="delivered"
        message="دریافت سفارش توسط مشتری تأیید شده است؟ مهلت ضمانت ۱۰ روزه از زمان این تأیید آغاز می‌شود."
        success="تحویل سفارش ثبت شد و مهلت ضمانت آغاز گردید." />}
      {["pending_payment", "payment_failed"].includes(record.status) && <ConfirmAction
        label="لغو سفارش و آزادسازی موجودی" resource="orders" action="cancel" color="error"
        message="سفارش لغو و موجودی رزروشده و امتیازهای مصرف‌شده آن آزاد شوند؟"
        success="سفارش لغو و موجودی آزاد شد." />}
      <ResendOrderSmsAction />
    </Stack>
  );
}

export function LotOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record?.id || record.deletedAt || record.status !== "active" || !["admin", "content"].includes(permissions ?? "")) return null;
  return <Stack direction="row" sx={{ py: 2 }}>
    <ConfirmAction label="همگام‌سازی بسته‌بندی‌ها" resource="lots" action="sync_packaging"
      message="بسته‌بندی‌های فعال تعریف‌شده برای این محموله همگام شوند؟ قیمت و وضعیت بسته‌های موجود حفظ می‌شود."
      success="بسته‌بندی‌های محموله همگام شدند." />
  </Stack>;
}

export function PaymentOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record || !["admin", "finance"].includes(permissions ?? "")) return null;
  if (record.status !== "pending" || record.deletedAt) return null;

  if (record.provider === "card_to_card") {
    return (
      <Stack sx={{ p: 2, alignItems: "flex-start" }} spacing={2}>
        <Alert severity="info">
          این پرداخت به شیوه کارت‌به‌کارت ثبت شده است. پس از بررسی حساب و تطبیق مشخصات فیش، می‌توانید با دکمه زیر پرداخت را تأیید نمایید.
        </Alert>
        <ConfirmAction
          label="تأیید فیش و ثبت پرداخت موفق"
          resource="payments"
          action="verify"
          message="آیا از صحت واریز وجه به حساب بانکی اطمینان دارید؟ با تأیید، وضعیت پرداخت و سفارش بلافاصله به «پرداخت‌شده» تغییر خواهد کرد."
          success="پرداخت با موفقیت تأیید و وضعیت سفارش به‌روز شد."
        />
      </Stack>
    );
  }

  if (record.provider !== "zarinpal" && record.provider !== "digipay") return null;
  const isDigipay = record.provider === "digipay";
  return (
    <Stack sx={{ p: 2, alignItems: "flex-start" }} spacing={2}>
      <Alert severity="info">
        {isDigipay
          ? "وضعیت پرداخت با استعلام از درگاه دیجی‌پی به‌روزرسانی می‌شود. این عملیات تأیید دستی نیست."
          : "وضعیت پرداخت با پاسخ زرین‌پال به‌روزرسانی می‌شود. این عملیات تأیید دستی پرداخت نیست."}
      </Alert>
      <ConfirmAction
        label={isDigipay ? "استعلام مجدد از دیجی‌پی" : "بررسی مجدد از زرین‌پال"}
        resource="payments"
        action="verify"
        reconcileDigipay={isDigipay}
        message={
          isDigipay
            ? "درخواست استعلام وضعیت این تراکنش به سرور دیجی‌پی ارسال می‌شود و وضعیت پرداخت و سفارش به‌روزرسانی خواهد شد."
            : "درخواست بررسی این تراکنش به زرین‌پال ارسال می‌شود و وضعیت پرداخت و سفارش بر اساس پاسخ درگاه به‌روزرسانی خواهد شد."
        }
        success="بررسی تراکنش انجام شد؛ وضعیت جدید را بررسی کنید."
      />
    </Stack>
  );
}

export function ReturnOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record || record.status !== "requested" || !["admin", "orders"].includes(permissions ?? "")) return null;
  return <Stack sx={{ p: 2 }} spacing={2}>
    <Alert severity="warning">پذیرش مرجوعی کالا را به موجودی برمی‌گرداند و امتیاز خرید را اصلاح می‌کند. بازپرداخت وجه به مشتری باید جداگانه انجام شود.</Alert>
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
      <ConfirmAction label="پذیرش و تکمیل مرجوعی" resource="returns" action="approve" note="optional" requireGoods
        message="تمام اقلام این سفارش به موجودی برمی‌گردند و سفارش مرجوع‌شده ثبت می‌شود. فقط پس از دریافت و بررسی کالا تأیید کنید. این عملیات پول را از درگاه بازپرداخت نمی‌کند."
        success="مرجوعی تکمیل شد. بازپرداخت وجه مشتری را جداگانه پیگیری کنید." />
      <ConfirmAction label="رد درخواست" resource="returns" action="reject" note="required" color="error"
        message="دلیل رد درخواست را برای مشتری ثبت کنید. موجودی و پرداخت سفارش تغییری نمی‌کنند."
        success="درخواست با توضیح شما رد شد." />
    </Stack>
  </Stack>;
}

export function RestoreButton() {
  const record = useRecordContext();
  const resource = useResourceContext();
  const dataProvider = useDataProvider();
  const notify = useNotify();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);

  if (!record?.deletedAt || !resource) return null;

  const handleRestore = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setBusy(true);
    try {
      await dataProvider.update(resource, {
        id: record.id,
        data: { restore: true },
        previousData: record,
      });
      notify("رکورد با موفقیت بازیابی شد.", { type: "success" });
      refresh();
    } catch {
      notify("خطا در بازیابی رکورد.", { type: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="outlined"
      color="success"
      size="small"
      onClick={handleRestore}
      disabled={busy}
      sx={{ mx: 0.5 }}
    >
      بازیابی
    </Button>
  );
}

export function DeletedRecordBanner() {
  const record = useRecordContext();
  if (!record?.deletedAt) return null;
  return (
    <Alert
      severity="warning"
      sx={{ mb: 2, display: "flex", alignItems: "center", justifyContent: "space-between" }}
      action={<RestoreButton />}
    >
      این رکورد در تاریخ {new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" }).format(new Date(String(record.deletedAt)))} حذف شده است و فقط برای مدیر ارشد در دسترس است.
    </Alert>
  );
}

