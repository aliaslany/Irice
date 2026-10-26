"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, LinearProgress, Stack, Typography } from "@mui/material";
import { FormDataConsumer, useInput, useResourceContext } from "react-admin";

export interface MediaUploadInputProps {
  source: string;
  mediaType?: "image" | "video";
  resource?: "lots" | "home_gallery";
}

const UploadStatus = createContext<{ pending: boolean; beginUpload: () => () => void }>({ pending: false, beginUpload: () => () => undefined });

/** Keep form save buttons disabled until all concurrent uploads have finished. */
export function MediaUploadProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const beginUpload = useCallback(() => {
    setCount((value) => value + 1);
    let finished = false;
    return () => {
      if (!finished) { finished = true; setCount((value) => Math.max(0, value - 1)); }
    };
  }, []);
  const value = useMemo(() => ({ pending: count > 0, beginUpload }), [count, beginUpload]);
  return <UploadStatus.Provider value={value}>{children}</UploadStatus.Provider>;
}

export function useMediaUploadPending(): boolean { return useContext(UploadStatus).pending; }

/** Uses array-scoped mediaType for lot media and form mediaType for gallery items. */
export function MediaUploadInput(props: MediaUploadInputProps) {
  return <FormDataConsumer>{({ formData, scopedFormData }) => <MediaUploadControl {...props}
    mediaType={props.mediaType ?? ((scopedFormData?.mediaType ?? formData.mediaType) === "video" ? "video" : "image")} />}</FormDataConsumer>;
}

function MediaUploadControl({ source, mediaType = "image", resource }: MediaUploadInputProps) {
  const { field } = useInput({ source });
  const currentResource = useResourceContext();
  const uploadResource = resource ?? currentResource;
  const uploadStatus = useContext(UploadStatus);
  const input = useRef<HTMLInputElement>(null);
  const requestRef = useRef<XMLHttpRequest | null>(null);
  const uploadId = useRef(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [localPreview, setLocalPreview] = useState("");
  useEffect(() => {
    setError(""); setLocalPreview(""); setBusy(false); setProgress(0);
    return () => { uploadId.current += 1; requestRef.current?.abort(); };
  }, [mediaType]);
  useEffect(() => () => { if (localPreview) URL.revokeObjectURL(localPreview); }, [localPreview]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const video = mediaType === "video";
    const accepted = video ? ["video/mp4", "video/webm"] : ["image/jpeg", "image/png", "image/webp"];
    const limit = (video ? 50 : 8) * 1024 * 1024;
    if (!accepted.includes(file.type) || file.size > limit) {
      setError(video ? "ویدیوی MP4 یا WebM با حجم حداکثر ۵۰ مگابایت انتخاب کنید." : "تصویر JPG، PNG یا WebP با حجم حداکثر ۸ مگابایت انتخاب کنید.");
      if (input.current) input.current.value = "";
      return;
    }
    if (uploadResource !== "lots" && uploadResource !== "home_gallery") { setError("آپلود در این بخش پشتیبانی نمی‌شود."); return; }
    const currentUpload = ++uploadId.current;
    const finishUpload = uploadStatus.beginUpload();
    setBusy(true); setProgress(0); setError("");
    try {
      setLocalPreview(URL.createObjectURL(file));
      const fileUrl = await new Promise<string>((resolve, reject) => {
        const request = new XMLHttpRequest();
        requestRef.current = request;
        request.open("POST", `/api/admin/media?resource=${encodeURIComponent(uploadResource)}`);
        request.withCredentials = true;
        request.timeout = 120_000;
        request.setRequestHeader("Content-Type", file.type);
        request.setRequestHeader("X-Upload-Filename", encodeURIComponent(file.name));
        request.upload.onprogress = (event) => { if (event.lengthComputable) setProgress(Math.round(event.loaded / event.total * 100)); };
        request.onload = () => {
          let result: { data?: { fileUrl?: string }; error?: { message?: string } };
          try { result = JSON.parse(request.responseText); } catch { reject(new Error("پاسخ آپلود معتبر نیست.")); return; }
          if (request.status < 200 || request.status >= 300 || !result.data?.fileUrl) reject(new Error(result.error?.message ?? "آپلود فایل انجام نشد."));
          else resolve(result.data.fileUrl);
        };
        request.onerror = () => reject(new Error("ارتباط هنگام آپلود قطع شد. دوباره تلاش کنید."));
        request.ontimeout = () => reject(new Error("زمان آپلود به پایان رسید. دوباره تلاش کنید."));
        request.onabort = () => reject(new Error("آپلود لغو شد."));
        request.send(file);
      });
      if (currentUpload !== uploadId.current) return;
      field.onChange(fileUrl);
      setLocalPreview("");
    } catch (caught) {
      if (currentUpload === uploadId.current) setError(caught instanceof Error ? caught.message : "آپلود فایل انجام نشد.");
    } finally {
      finishUpload();
      if (currentUpload === uploadId.current) { requestRef.current = null; setBusy(false); if (input.current) input.current.value = ""; }
    }
  };

  const preview = localPreview || (typeof field.value === "string" ? field.value : "");
  return <Stack spacing={1} sx={{ mb: 2, width: "100%" }}>
    <input ref={input} type="file" hidden accept={mediaType === "video" ? "video/mp4,video/webm" : "image/jpeg,image/png,image/webp"}
      onChange={(event) => void upload(event.target.files?.[0])} />
    <Button variant="outlined" disabled={busy} onClick={() => input.current?.click()}>
      {busy ? "در حال آپلود…" : mediaType === "video" ? "آپلود ویدیو از دستگاه" : "آپلود تصویر از دستگاه"}
    </Button>
    {busy && <Box role="status"><LinearProgress variant="determinate" value={progress} />
      <Typography variant="caption">{new Intl.NumberFormat("fa-IR").format(progress)}٪ — تا پایان آپلود منتظر بمانید.</Typography></Box>}
    {error && <Alert severity="error">{error}</Alert>}
    {preview && (mediaType === "video"
      ? <Box component="video" src={preview} controls preload="metadata" sx={{ maxWidth: 420, width: "100%", maxHeight: 260, borderRadius: 2 }} />
      : <Box component="img" src={preview} alt="پیش‌نمایش فایل انتخاب‌شده" sx={{ maxWidth: 320, width: "100%", maxHeight: 220, objectFit: "contain", borderRadius: 2 }} />)}
    <Typography variant="caption" color="text.secondary">پس از تکمیل آپلود، فرم را ذخیره کنید تا فایل در سایت نمایش داده شود.</Typography>
  </Stack>;
}
