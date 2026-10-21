"use client";

import { useState } from "react";
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, FormControlLabel, Stack, TextField,
} from "@mui/material";
import { useDataProvider, useNotify, usePermissions, useRecordContext, useRefresh, useResourceContext } from "react-admin";
import { apiRequest } from "./providers";

function ConfirmAction({ label, resource, action, message, success, note, requireGoods, color = "primary" }: {
  label: string; resource: string; action: string; message: string; success: string;
  note?: "optional" | "required"; requireGoods?: boolean; color?: "primary" | "error";
}) {
  const record = useRecordContext();
  const refresh = useRefresh();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");
  const [goodsConfirmed, setGoodsConfirmed] = useState(false);
  const [error, setError] = useState("");
  if (!record) return null;

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/admin/${resource}/${encodeURIComponent(record.id)}/${action}`, {
        method: "POST",
        body: JSON.stringify(note ? { resolutionNote: resolutionNote.trim() } : {}),
      });
      setOpen(false);
      setResolutionNote("");
      setGoodsConfirmed(false);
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
          disabled={busy || (note === "required" && !resolutionNote.trim()) || (requireGoods && !goodsConfirmed)}>
          {busy ? "در حال انجام…" : "تأیید و ثبت"}
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}

export function OrderOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record || record.status !== "paid" || !["admin", "orders"].includes(permissions ?? "")) return null;
  return <Stack direction="row" sx={{ p: 2 }}>
    <ConfirmAction label="ثبت تکمیل سفارش" resource="orders" action="fulfill"
      message="با تأیید، سفارش پرداخت‌شده تکمیل و زمان تکمیل ثبت می‌شود. مهلت مرجوعی از این زمان محاسبه می‌شود؛ ابتدا انجام تحویل را بررسی کنید."
      success="تکمیل سفارش ثبت شد." />
  </Stack>;
}

export function PaymentOperations() {
  const record = useRecordContext();
  const { permissions } = usePermissions<string>();
  if (!record || !["admin", "finance"].includes(permissions ?? "")) return null;
  if (record.status !== "pending") return null;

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

