"use client";

import { useRef, useState } from "react";
import { Alert, Box, Button, Stack } from "@mui/material";
import { useInput } from "react-admin";

/** Upload the actual image; the resulting path stays editable in the normal form. */
export function ImageUploadInput({ source = "heroImageUrl" }: { source?: string }) {
  const { field } = useInput({ source });
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError('فایل JPG، PNG یا WebP با حجم حداکثر ۸ مگابایت انتخاب کنید.');
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch('/api/admin/images', {
        method: 'POST', credentials: 'same-origin', body: file,
        headers: { 'Content-Type': file.type },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? 'آپلود تصویر انجام نشد.');
      field.onChange(result.data.fileUrl);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'آپلود تصویر انجام نشد.'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };
  return <Stack spacing={1} sx={{ mb: 3 }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
      onChange={(event) => void upload(event.target.files?.[0])} />
    <Button variant="outlined" disabled={busy} onClick={() => input.current?.click()}>
      {busy ? 'در حال آپلود…' : 'آپلود تصویر از دستگاه'}
    </Button>
    {error && <Alert severity="error">{error}</Alert>}
    {field.value && <Box component="img" src={String(field.value)} alt="پیش‌نمایش تصویر محصول"
      sx={{ maxWidth: 320, width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 2 }} />}
    <Alert severity="info">پس از آپلود، محصول را ذخیره کنید تا تصویر در سایت نمایش داده شود.</Alert>
  </Stack>;
}
