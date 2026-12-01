"use client";

import { useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Paper,
  Tooltip,
  Typography,
} from "@mui/material";
import DeleteIcon from "@mui/icons-material/Delete";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import { useInput } from "react-admin";

interface MultiImageUploadInputProps {
  heroSource?: string;
  gallerySource?: string;
  label?: string;
}

export function MultiImageUploadInput({
  heroSource = "heroImageUrl",
  gallerySource = "galleryImageUrls",
  label = "تصاویر و گالری (چندتصویری)",
}: MultiImageUploadInputProps) {
  const { field: heroField } = useInput({ source: heroSource });
  const { field: galleryField } = useInput({ source: gallerySource });

  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const heroUrl = typeof heroField.value === "string" ? heroField.value : "";
  const rawGallery = Array.isArray(galleryField.value) ? galleryField.value : [];
  const galleryUrls: string[] = rawGallery.filter((url): url is string => typeof url === "string" && Boolean(url));

  // Full set of unique images
  const allImages = Array.from(new Set([
    ...(heroUrl ? [heroUrl] : []),
    ...galleryUrls,
  ]));

  const uploadSingle = async (file: File): Promise<string> => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) {
      throw new Error(`فایل «${file.name}» باید فرمت JPG، PNG یا WebP و حداکثر ۸ مگابایت باشد.`);
    }
    const response = await fetch("/api/admin/images", {
      method: "POST",
      credentials: "same-origin",
      body: file,
      headers: { "Content-Type": file.type },
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message ?? `آپلود «${file.name}» با خطا مواجه شد.`);
    }
    return result.data.fileUrl;
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");

    try {
      const uploadPromises = Array.from(files).map((f) => uploadSingle(f));
      const newUrls = await Promise.all(uploadPromises);

      let newHero = heroUrl;
      const updatedGallery = [...galleryUrls];

      for (const url of newUrls) {
        if (!newHero) {
          newHero = url;
        }
        if (!updatedGallery.includes(url)) {
          updatedGallery.push(url);
        }
      }

      heroField.onChange(newHero);
      galleryField.onChange(updatedGallery);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "آپلود تصاویر با خطا مواجه شد.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleSetHero = (url: string) => {
    heroField.onChange(url);
    if (!galleryUrls.includes(url)) {
      galleryField.onChange([url, ...galleryUrls]);
    }
  };

  const handleRemove = (urlToRemove: string) => {
    const updatedGallery = galleryUrls.filter((u) => u !== urlToRemove);
    galleryField.onChange(updatedGallery);

    if (heroUrl === urlToRemove) {
      const nextHero = updatedGallery[0] ?? "";
      heroField.onChange(nextHero);
    }
  };

  return (
    <Box sx={{ mb: 3, p: 2, border: "1px dashed #c4c4c4", borderRadius: 2, backgroundColor: "#fafaf8" }}>
      <Box sx={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "#1c3822" }}>
          {label} ({allImages.length} تصویر ثبت شده)
        </Typography>
        <Button
          variant="contained"
          size="small"
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <AddPhotoAlternateIcon />}
          onClick={() => inputRef.current?.click()}
          sx={{ backgroundColor: "#2d5a35", "&:hover": { backgroundColor: "#1e3e24" } }}
        >
          {busy ? "در حال آپلود چند تصویر…" : "افزودن تصاویر (انتخاب تکی یا همزمان)"}
        </Button>
      </Box>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}

      {allImages.length === 0 ? (
        <Box sx={{ p: 3, textAlign: "center", color: "text.secondary" }}>
          هنوز تصویری بارگذاری نشده است. می‌توانید یک یا چند تصویر را هم‌زمان انتخاب و بارگذاری نمایید.
        </Box>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(3, 1fr)", md: "repeat(4, 1fr)" },
            gap: 2,
            mt: 1.5,
          }}
        >
          {allImages.map((imgUrl, idx) => {
            const isHero = imgUrl === heroUrl;
            return (
              <Paper
                key={imgUrl + idx}
                elevation={isHero ? 3 : 1}
                sx={{
                  position: "relative",
                  borderRadius: 2,
                  overflow: "hidden",
                  border: isHero ? "2px solid #2d5a35" : "1px solid #e0e0e0",
                  backgroundColor: "#fff",
                }}
              >
                <Box
                  component="img"
                  src={imgUrl}
                  alt={`تصویر ${idx + 1}`}
                  sx={{
                    width: "100%",
                    height: 140,
                    objectFit: "cover",
                    display: "block",
                  }}
                />
                {isHero && (
                  <Chip
                    label="تصویر اصلی"
                    size="small"
                    color="success"
                    sx={{
                      position: "absolute",
                      top: 6,
                      right: 6,
                      fontSize: "0.7rem",
                      height: 22,
                      fontWeight: 700,
                    }}
                  />
                )}
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    p: 0.5,
                    backgroundColor: "rgba(255,255,255,0.9)",
                    borderTop: "1px solid #f0f0f0",
                  }}
                >
                  <Tooltip title={isHero ? "تصویر اصلی فعلی" : "تنظیم به عنوان تصویر اصلی"}>
                    <span>
                      <IconButton
                        size="small"
                        color={isHero ? "success" : "default"}
                        onClick={() => handleSetHero(imgUrl)}
                        disabled={isHero}
                      >
                        {isHero ? <StarIcon fontSize="small" /> : <StarBorderIcon fontSize="small" />}
                      </IconButton>
                    </span>
                  </Tooltip>
                  <Tooltip title="حذف تصویر">
                    <IconButton size="small" color="error" onClick={() => handleRemove(imgUrl)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Paper>
            );
          })}
        </Box>
      )}

      <Typography variant="caption" sx={{ display: "block", mt: 1.5, color: "text.secondary" }}>
        💡 نکته: تصویر اصلی با ستاره سبز مشخص است. پس از افزودن یا حذف تصاویر، دکمه ذخیره پایین صفحه را بزنید.
      </Typography>
    </Box>
  );
}
