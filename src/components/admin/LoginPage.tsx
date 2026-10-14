"use client";

import { useState, type FormEvent } from "react";
import { Alert, Box, Button, CircularProgress, Link, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import AgricultureIcon from "@mui/icons-material/Agriculture";
import { Login, useLogin } from "react-admin";

function LoginForm() {
  const login = useLogin();
  const [method, setMethod] = useState<"account" | "token">("account");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await login(method === "account" ? { email: email.trim(), password } : { token });
      setPassword("");
      setToken("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ورود انجام نشد. اطلاعات ورود را بررسی کنید.");
    } finally {
      setBusy(false);
    }
  };

  return <Box sx={{ px: { xs: 2, sm: 4 }, pb: 4 }}>
    <Typography component="h1" variant="h5" align="center" sx={{ fontWeight: 700 }}>مدیریت آیرایس</Typography>
    <Typography align="center" color="text.secondary" variant="body2" sx={{ mt: 1, mb: 2 }}>
      محصولات، سفارش‌ها و پرداخت‌ها در یک پنل
    </Typography>
    <Tabs value={method} onChange={(_, value: "account" | "token") => { setMethod(value); setError(""); }}
      variant="fullWidth" aria-label="روش ورود" sx={{ mb: 2 }}>
      <Tab value="account" label="حساب مدیر" disabled={busy} />
      <Tab value="token" label="توکن مدیریت فعلی" disabled={busy} />
    </Tabs>
    <Box component="form" onSubmit={submit}>
      <Stack spacing={2}>
        {method === "account" ? <>
          <TextField name="email" label="ایمیل" type="email" autoComplete="username" required
            value={email} onChange={(event) => setEmail(event.target.value)} disabled={busy} fullWidth
            slotProps={{ htmlInput: { dir: "ltr", maxLength: 254 } }} />
          <TextField name="password" label="رمز عبور" type="password" autoComplete="current-password" required
            value={password} onChange={(event) => setPassword(event.target.value)} disabled={busy} fullWidth
            slotProps={{ htmlInput: { dir: "ltr", maxLength: 1024 } }} />
        </> : <>
          <Alert severity="info">با توکن مدیریت فعلی وارد شوید و از «حساب‌های مدیران» برای همکاران حساب جداگانه بسازید.</Alert>
          <TextField name="token" label="توکن مدیریت" type="password" autoComplete="off" required
            value={token} onChange={(event) => setToken(event.target.value)} disabled={busy} fullWidth
            slotProps={{ htmlInput: { dir: "ltr", maxLength: 4096 } }} />
        </>}
        {error && <Alert severity="error" role="alert">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy}
          startIcon={busy ? <CircularProgress size={18} color="inherit" /> : undefined}>
          {busy ? "در حال ورود…" : "ورود به پنل"}
        </Button>
        <Link href="/" align="center" underline="hover" color="text.secondary">بازگشت به فروشگاه</Link>
      </Stack>
    </Box>
  </Box>;
}

export function AdminLoginPage() {
  return <Login avatarIcon={<AgricultureIcon />} dir="rtl" sx={{
    backgroundImage: "none", bgcolor: "background.default", height: "auto", py: 4,
    "& .RaLogin-card": { width: "calc(100% - 32px)", maxWidth: 450, minWidth: 0, mt: { xs: 2, sm: 6 } },
    "& .RaLogin-icon": { bgcolor: "primary.main", width: 54, height: 54 },
  }}><LoginForm /></Login>;
}
