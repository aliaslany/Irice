"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import EditIcon from "@mui/icons-material/Edit";
import EmailIcon from "@mui/icons-material/Email";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import KeyIcon from "@mui/icons-material/Key";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import SyncIcon from "@mui/icons-material/Sync";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import WifiTetheringIcon from "@mui/icons-material/WifiTethering";
import { useNotify } from "react-admin";
import { roleChoices } from "./fields";

export interface ManagerMailboxRecord {
  id: string;
  adminUserId: string | null;
  adminUserName: string | null;
  adminUserEmail: string | null;
  adminUserRole: string | null;
  localPart: string;
  address: string;
  displayName: string;
  isActive: boolean;
  publicHost: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  customImapHost: string | null;
  customImapPort: number | null;
  customImapSecure: boolean | null;
  customSmtpHost: string | null;
  customSmtpPort: number | null;
  customSmtpSecure: boolean | null;
  unreadCount: number;
  totalMessages: number;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ManagerAccountOption {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  hasMailbox: boolean;
  mailboxCount: number;
}

interface MailboxCredentialsDetail {
  mailboxId: string;
  address: string;
  displayName: string;
  username: string;
  password: string;
  domain: string;
  imap: { host: string; port: number; security: string };
  pop3: { host: string; port: number; security: string };
  smtp: { host: string; portSsl: number; portStartTls: number; security: string };
  serverConnect: { imapHost: string; imapPort: number; smtpHost: string; smtpPort: number };
}

interface FormState {
  mode: "create" | "edit";
  mailboxId?: string;
  localPart: string;
  displayName: string;
  adminUserId: string;
  password: string;
  isActive: boolean;
  imapHost: string;
  imapPort: string;
  imapSecure: "default" | "true" | "false";
  smtpHost: string;
  smtpPort: string;
  smtpSecure: "default" | "true" | "false";
}

function generateReadablePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function roleLabel(role: string | null | undefined): string {
  if (!role) return "";
  return roleChoices.find((c) => c.id === role)?.name ?? role;
}

function formatDateFa(iso: string | null): string {
  if (!iso) return "هنوز همگام‌سازی نشده";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function normalizeLocalPartInput(raw: string, domain: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed.includes("@")) return trimmed;
  const [local, host] = trimmed.split("@");
  if (!host || host === domain.toLowerCase()) return local ?? "";
  return trimmed;
}

function triBoolToSelect(value: boolean | null): "default" | "true" | "false" {
  if (value === true) return "true";
  if (value === false) return "false";
  return "default";
}

function selectToTriBool(value: "default" | "true" | "false"): boolean | null {
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (typeof init.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (res.ok) throw new Error("پاسخ نامعتبر از سرور");
    }
  }
  if (!res.ok) {
    const errObj = json.error as Record<string, unknown> | undefined;
    const msg =
      (typeof errObj?.message === "string" && errObj.message) ||
      (typeof json.message === "string" && json.message) ||
      "درخواست انجام نشد.";
    throw new Error(msg);
  }
  return json as T;
}

export function ManagerMailboxesPanel({
  adminUserId,
  defaultDisplayName,
  onChanged,
}: {
  adminUserId?: string | undefined;
  defaultDisplayName?: string | undefined;
  onChanged?: (() => void) | undefined;
}) {
  const notify = useNotify();
  const isScoped = Boolean(adminUserId);

  const [loading, setLoading] = useState(true);
  const [mailboxes, setMailboxes] = useState<ManagerMailboxRecord[]>([]);
  const [admins, setAdmins] = useState<ManagerAccountOption[]>([]);
  const [domain, setDomain] = useState("azdast.ir");
  const [publicHost, setPublicHost] = useState("mail.azdast.ir");

  // Filters (global mode)
  const [searchQuery, setSearchQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");

  // Provisioning banner
  const [provisioning, setProvisioning] = useState(false);
  const [recentSecrets, setRecentSecrets] = useState<Array<{ address: string; displayName: string; password: string }>>([]);

  // Create / Edit Dialog
  const [formOpen, setFormOpen] = useState(false);
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [formState, setFormState] = useState<FormState>({
    mode: "create",
    localPart: "",
    displayName: "",
    adminUserId: adminUserId ?? "",
    password: "",
    isActive: true,
    imapHost: "",
    imapPort: "",
    imapSecure: "default",
    smtpHost: "",
    smtpPort: "",
    smtpSecure: "default",
  });

  // Delete Dialog
  const [deleteTarget, setDeleteTarget] = useState<ManagerMailboxRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Credentials & Diagnostics Dialog
  const [detailMailbox, setDetailMailbox] = useState<ManagerMailboxRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSetup, setDetailSetup] = useState<MailboxCredentialsDetail | null>(null);
  const [revealPassword, setRevealPassword] = useState(false);
  const [customResetPassword, setCustomResetPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [syncingImap, setSyncingImap] = useState(false);
  const [testResult, setTestResult] = useState<{
    imap: { ok: boolean; latencyMs: number; message: string };
    smtp: { ok: boolean; latencyMs: number; message: string };
  } | null>(null);

  // Quick toggle state
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadMailboxes = useCallback(async () => {
    setLoading(true);
    try {
      const qs = adminUserId ? `?adminUserId=${encodeURIComponent(adminUserId)}` : "";
      const json = await fetchJson<{
        data: {
          mailboxes: ManagerMailboxRecord[];
          admins: ManagerAccountOption[];
          domain: string;
          publicHost: string;
        };
      }>(`/api/admin/mail/mailboxes${qs}`);
      setMailboxes(json.data.mailboxes);
      setAdmins(json.data.admins ?? []);
      setDomain(json.data.domain || "azdast.ir");
      setPublicHost(json.data.publicHost || "mail.azdast.ir");
    } catch (err) {
      notify(err instanceof Error ? err.message : "خطا در دریافت لیست ایمیل‌های مدیران", { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [adminUserId, notify]);

  useEffect(() => {
    void loadMailboxes();
  }, [loadMailboxes]);

  const filteredMailboxes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mailboxes.filter((box) => {
      if (statusFilter === "active" && !box.isActive) return false;
      if (statusFilter === "inactive" && box.isActive) return false;
      if (ownerFilter === "unassigned" && box.adminUserId !== null) return false;
      if (ownerFilter !== "all" && ownerFilter !== "unassigned" && box.adminUserId !== ownerFilter) return false;
      if (!q) return true;
      return (
        box.address.toLowerCase().includes(q) ||
        box.displayName.toLowerCase().includes(q) ||
        (box.adminUserName ?? "").toLowerCase().includes(q) ||
        (box.adminUserEmail ?? "").toLowerCase().includes(q)
      );
    });
  }, [mailboxes, ownerFilter, searchQuery, statusFilter]);

  function copyText(value: string, label: string) {
    void navigator.clipboard?.writeText(value);
    notify(`«${label}» کپی شد.`, { type: "info" });
  }

  function openCreateDialog() {
    setFormError("");
    setFormState({
      mode: "create",
      localPart: "",
      displayName: defaultDisplayName ?? "",
      adminUserId: adminUserId ?? "",
      password: "",
      isActive: true,
      imapHost: "",
      imapPort: "",
      imapSecure: "default",
      smtpHost: "",
      smtpPort: "",
      smtpSecure: "default",
    });
    setFormOpen(true);
  }

  function openEditDialog(box: ManagerMailboxRecord) {
    setFormError("");
    setFormState({
      mode: "edit",
      mailboxId: box.id,
      localPart: box.localPart,
      displayName: box.displayName,
      adminUserId: box.adminUserId ?? "",
      password: "",
      isActive: box.isActive,
      imapHost: box.customImapHost ?? "",
      imapPort: box.customImapPort ? String(box.customImapPort) : "",
      imapSecure: triBoolToSelect(box.customImapSecure),
      smtpHost: box.customSmtpHost ?? "",
      smtpPort: box.customSmtpPort ? String(box.customSmtpPort) : "",
      smtpSecure: triBoolToSelect(box.customSmtpSecure),
    });
    setFormOpen(true);
  }

  async function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const cleanedLocal = normalizeLocalPartInput(formState.localPart, domain);
    if (cleanedLocal.includes("@")) {
      setFormError(`لطفاً فقط بخش قبل از @${domain} را وارد کنید (بدون دامنه دیگر).`);
      return;
    }
    if (!cleanedLocal) {
      setFormError("شناسه ایمیل نمی‌تواند خالی باشد.");
      return;
    }
    if (formState.password.trim() && formState.password.trim().length < 8) {
      setFormError("رمز عبور ایمیل باید حداقل ۸ کاراکتر باشد.");
      return;
    }

    setSavingForm(true);
    try {
      const imapPortNum = formState.imapPort.trim() ? Number(formState.imapPort.trim()) : null;
      const smtpPortNum = formState.smtpPort.trim() ? Number(formState.smtpPort.trim()) : null;
      if (imapPortNum !== null && (!Number.isInteger(imapPortNum) || imapPortNum < 1 || imapPortNum > 65535)) {
        setFormError("پورت IMAP معتبر نیست.");
        setSavingForm(false);
        return;
      }
      if (smtpPortNum !== null && (!Number.isInteger(smtpPortNum) || smtpPortNum < 1 || smtpPortNum > 65535)) {
        setFormError("پورت SMTP معتبر نیست.");
        setSavingForm(false);
        return;
      }

      if (formState.mode === "create") {
        const res = await fetchJson<{ data: { mailbox: ManagerMailboxRecord; initialPassword: string } }>(
          "/api/admin/mail/mailboxes",
          {
            method: "POST",
            body: JSON.stringify({
              action: "create",
              localPart: cleanedLocal,
              displayName: formState.displayName.trim(),
              adminUserId: formState.adminUserId || null,
              isActive: formState.isActive,
              ...(formState.password.trim() ? { password: formState.password.trim() } : {}),
              ...(formState.imapHost.trim() ? { imapHost: formState.imapHost.trim() } : {}),
              ...(imapPortNum !== null ? { imapPort: imapPortNum } : {}),
              ...(formState.imapSecure !== "default" ? { imapSecure: selectToTriBool(formState.imapSecure) } : {}),
              ...(formState.smtpHost.trim() ? { smtpHost: formState.smtpHost.trim() } : {}),
              ...(smtpPortNum !== null ? { smtpPort: smtpPortNum } : {}),
              ...(formState.smtpSecure !== "default" ? { smtpSecure: selectToTriBool(formState.smtpSecure) } : {}),
            }),
          },
        );
        setRecentSecrets((prev) => [
          {
            address: res.data.mailbox.address,
            displayName: res.data.mailbox.displayName,
            password: res.data.initialPassword,
          },
          ...prev,
        ]);
        notify(`ایمیل سازمانی ${res.data.mailbox.address} ایجاد شد.`, { type: "success" });
      } else if (formState.mailboxId) {
        const res = await fetchJson<{ data: { mailbox: ManagerMailboxRecord; rotatedPassword?: string } }>(
          `/api/admin/mail/mailboxes/${encodeURIComponent(formState.mailboxId)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              localPart: cleanedLocal,
              displayName: formState.displayName.trim(),
              adminUserId: formState.adminUserId || null,
              isActive: formState.isActive,
              ...(formState.password.trim() ? { newPassword: formState.password.trim() } : {}),
              imapHost: formState.imapHost.trim() || null,
              imapPort: imapPortNum,
              imapSecure: selectToTriBool(formState.imapSecure),
              smtpHost: formState.smtpHost.trim() || null,
              smtpPort: smtpPortNum,
              smtpSecure: selectToTriBool(formState.smtpSecure),
            }),
          },
        );
        if (res.data.rotatedPassword) {
          setRecentSecrets((prev) => [
            {
              address: res.data.mailbox.address,
              displayName: res.data.mailbox.displayName,
              password: res.data.rotatedPassword!,
            },
            ...prev,
          ]);
        }
        notify(`ایمیل سازمانی ${res.data.mailbox.address} به‌روزرسانی شد.`, { type: "success" });
      }

      setFormOpen(false);
      await loadMailboxes();
      onChanged?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "ذخیره ایمیل با خطا مواجه شد.");
    } finally {
      setSavingForm(false);
    }
  }

  async function handleToggleActive(box: ManagerMailboxRecord) {
    setTogglingId(box.id);
    try {
      const nextActive = !box.isActive;
      await fetchJson(`/api/admin/mail/mailboxes/${encodeURIComponent(box.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: nextActive }),
      });
      notify(
        nextActive
          ? `صندوق ${box.address} فعال شد.`
          : `صندوق ${box.address} موقتاً غیرفعال شد.`,
        { type: "success" },
      );
      await loadMailboxes();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "تغییر وضعیت صندوق انجام نشد.", { type: "error" });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetchJson(`/api/admin/mail/mailboxes/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
      });
      notify(`ایمیل سازمانی ${deleteTarget.address} حذف شد.`, { type: "success" });
      setDeleteTarget(null);
      await loadMailboxes();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "حذف صندوق با خطا مواجه شد.", { type: "error" });
    } finally {
      setDeleting(false);
    }
  }

  async function handleProvisionAll() {
    setProvisioning(true);
    try {
      const res = await fetchJson<{
        data: { created: Array<{ address: string; displayName: string; initialPassword: string }> };
      }>("/api/admin/mail/mailboxes", {
        method: "POST",
        body: JSON.stringify({ action: "provision_all" }),
      });
      const created = res.data.created ?? [];
      if (created.length > 0) {
        setRecentSecrets((prev) => [
          ...created.map((c) => ({ address: c.address, displayName: c.displayName, password: c.initialPassword })),
          ...prev,
        ]);
        notify(`${created.length} صندوق ایمیل جدید برای مدیران ایجاد شد.`, { type: "success" });
      } else {
        notify("تمامی مدیران فعال هم‌اکنون دارای صندوق ایمیل سازمانی هستند.", { type: "info" });
      }
      await loadMailboxes();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "ساخت خودکار صندوق‌ها انجام نشد.", { type: "error" });
    } finally {
      setProvisioning(false);
    }
  }

  async function openDetailDialog(box: ManagerMailboxRecord) {
    setDetailMailbox(box);
    setDetailSetup(null);
    setRevealPassword(false);
    setCustomResetPassword("");
    setTestResult(null);
    setDetailLoading(true);
    try {
      const res = await fetchJson<{ data: MailboxCredentialsDetail }>(
        `/api/admin/mail/mailboxes/${encodeURIComponent(box.id)}`,
      );
      setDetailSetup(res.data);
    } catch (err) {
      notify(err instanceof Error ? err.message : "دریافت اطلاعات اتصال انجام نشد.", { type: "error" });
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleResetPasswordInDetail(e: React.FormEvent) {
    e.preventDefault();
    if (!detailMailbox) return;
    if (customResetPassword.trim() && customResetPassword.trim().length < 8) {
      notify("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.", { type: "error" });
      return;
    }
    setResettingPassword(true);
    try {
      await fetchJson(`/api/admin/mail/mailboxes/${encodeURIComponent(detailMailbox.id)}`, {
        method: "POST",
        body: JSON.stringify({
          action: "reset_password",
          ...(customResetPassword.trim() ? { password: customResetPassword.trim() } : {}),
        }),
      });
      const fresh = await fetchJson<{ data: MailboxCredentialsDetail }>(
        `/api/admin/mail/mailboxes/${encodeURIComponent(detailMailbox.id)}`,
      );
      setDetailSetup(fresh.data);
      setRevealPassword(true);
      setCustomResetPassword("");
      setRecentSecrets((prev) => [
        { address: fresh.data.address, displayName: fresh.data.displayName, password: fresh.data.password },
        ...prev,
      ]);
      notify("رمز عبور صندوق ایمیل با موفقیت تغییر کرد.", { type: "success" });
    } catch (err) {
      notify(err instanceof Error ? err.message : "تغییر رمز ایمیل انجام نشد.", { type: "error" });
    } finally {
      setResettingPassword(false);
    }
  }

  async function handleTestConnectionInDetail() {
    if (!detailMailbox) return;
    setTestingConn(true);
    setTestResult(null);
    try {
      const res = await fetchJson<{
        data: {
          imap: { ok: boolean; latencyMs: number; message: string };
          smtp: { ok: boolean; latencyMs: number; message: string };
        };
      }>(`/api/admin/mail/mailboxes/${encodeURIComponent(detailMailbox.id)}`, {
        method: "POST",
        body: JSON.stringify({ action: "test" }),
      });
      setTestResult(res.data);
    } catch (err) {
      notify(err instanceof Error ? err.message : "تست اتصال با خطا مواجه شد.", { type: "error" });
    } finally {
      setTestingConn(false);
    }
  }

  async function handleSyncImapInDetail() {
    if (!detailMailbox) return;
    setSyncingImap(true);
    try {
      const res = await fetchJson<{ data: { syncedCount: number; error?: string } }>(
        `/api/admin/mail/mailboxes/${encodeURIComponent(detailMailbox.id)}`,
        {
          method: "POST",
          body: JSON.stringify({ action: "sync" }),
        },
      );
      if (res.data.error) {
        notify(res.data.error, { type: "warning" });
      } else {
        notify(
          res.data.syncedCount > 0
            ? `${res.data.syncedCount} پیام جدید همگام‌سازی شد.`
            : "صندوق کاملاً به‌روز است.",
          { type: "success" },
        );
      }
      await loadMailboxes();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "همگام‌سازی IMAP ناموفق بود.", { type: "error" });
    } finally {
      setSyncingImap(false);
    }
  }

  return (
    <Card sx={{ mt: isScoped ? 3 : 0, borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        {/* Header */}
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            mb: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                bgcolor: "rgba(194, 136, 52, 0.14)",
                color: "#9c6b1c",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <EmailIcon />
            </Box>
            <div>
              <Typography variant="h6" sx={{ fontWeight: 800, fontSize: isScoped ? "1rem" : "1.125rem" }}>
                {isScoped
                  ? `ایمیل‌های سازمانی متصل به این مدیر (@${domain})`
                  : `مدیریت ایمیل‌های سازمانی مدیران (@${domain})`}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {isScoped
                  ? "ایجاد، تغییر آدرس، تغییر رمز، فعال/غیرفعال‌سازی یا حذف صندوق‌های @azdast.ir اختصاص‌یافته به این مدیر"
                  : "ساخت، ویرایش آدرس (@azdast.ir)، تخصیص به مدیران، تغییر رمز، غیرفعال‌سازی و حذف صندوق‌های ایمیل مدیران"}
              </Typography>
            </div>
          </Box>

          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            <Button
              variant="contained"
              color="primary"
              size="small"
              startIcon={<AddIcon />}
              onClick={openCreateDialog}
              sx={{ fontWeight: 700 }}
            >
              ساخت ایمیل جدید
            </Button>
            {!isScoped && (
              <>
                <Button
                  variant="outlined"
                  color="secondary"
                  size="small"
                  startIcon={<AutoFixHighIcon />}
                  onClick={handleProvisionAll}
                  disabled={provisioning}
                  sx={{ fontWeight: 700 }}
                >
                  {provisioning ? "در حال ساخت…" : "ساخت خودکار برای مدیران بدون ایمیل"}
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  href="/admin/mail"
                  endIcon={<OpenInNewIcon fontSize="small" />}
                  sx={{ fontWeight: 700 }}
                >
                  صندوق وب‌میل
                </Button>
              </>
            )}
            <Tooltip title="به‌روزرسانی فهرست">
              <IconButton size="small" onClick={() => void loadMailboxes()} disabled={loading}>
                <RefreshIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Freshly created / rotated passwords banner */}
        {recentSecrets.length > 0 && (
          <Alert
            severity="success"
            sx={{ mb: 2, borderRadius: 2 }}
            onClose={() => setRecentSecrets([])}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>
              مشخصات صندوق‌های تازه‌ساخته‌شده یا رمزهای جدید (برای ارسال به مدیران):
            </Typography>
            <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>
              {recentSecrets.map((item, idx) => (
                <Box
                  key={`${item.address}-${idx}`}
                  sx={{
                    p: 1.25,
                    borderRadius: 1.5,
                    bgcolor: "#ffffff",
                    border: "1px solid #a7f3d0",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, display: "block" }}>
                      {item.displayName}
                    </Typography>
                    <Typography variant="caption" dir="ltr" sx={{ fontFamily: "monospace", display: "block", color: "#1c3822" }}>
                      {item.address}
                    </Typography>
                    <Typography variant="caption" sx={{ display: "block" }}>
                      رمز:{" "}
                      <code dir="ltr" style={{ background: "#f5f5f4", padding: "1px 6px", borderRadius: 4 }}>
                        {item.password}
                      </code>
                    </Typography>
                  </Box>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    startIcon={<ContentCopyIcon fontSize="small" />}
                    onClick={() => copyText(`${item.address}\nرمز: ${item.password}`, item.address)}
                  >
                    کپی
                  </Button>
                </Box>
              ))}
            </Box>
          </Alert>
        )}

        {/* Filters in global mode */}
        {!isScoped && (
          <Grid container spacing={1.5} sx={{ mb: 2 }}>
            <Grid size={{ xs: 12, sm: 5 }}>
              <TextField
                fullWidth
                size="small"
                label="جست‌وجو در آدرس ایمیل، نام نمایشی یا مدیر"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="فیلتر بر اساس مدیر / مالک"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
              >
                <MenuItem value="all">همه صندوق‌ها (مدیران + عمومی)</MenuItem>
                <MenuItem value="unassigned">فقط صندوق‌های عمومی (بدون مدیر متصل)</MenuItem>
                {admins.map((a) => (
                  <MenuItem key={a.id} value={a.id}>
                    {a.name} ({roleLabel(a.role)})
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 3 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="وضعیت صندوق"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
              >
                <MenuItem value="all">همه</MenuItem>
                <MenuItem value="active">فعال</MenuItem>
                <MenuItem value="inactive">غیرفعال</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        )}

        {/* Table */}
        {loading ? (
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", py: 4, gap: 1.5 }}>
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">
              در حال دریافت صندوق‌های ایمیل…
            </Typography>
          </Box>
        ) : filteredMailboxes.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: 2 }}>
            {mailboxes.length === 0
              ? isScoped
                ? "هنوز ایمیل سازمانی به این مدیر متصل نشده است. با دکمه «ساخت ایمیل جدید» یک نشانی اختصاص دهید."
                : "هنوز صندوق ایمیل سازمانی تعریف نشده است."
              : "صندوقی مطابق با فیلتر جست‌وجو یافت نشد."}
          </Alert>
        ) : (
          <TableContainer sx={{ border: "1px solid #e5e1d8", borderRadius: 2 }}>
            <Table size="small" sx={{ minWidth: 680 }}>
              <TableHead>
                <TableRow>
                  <TableCell>نشانی ایمیل (@{domain})</TableCell>
                  <TableCell>نام نمایشی فرستنده</TableCell>
                  {!isScoped && <TableCell>مدیر متصل (مالک)</TableCell>}
                  <TableCell>پیام‌ها / همگام‌سازی</TableCell>
                  <TableCell>وضعیت</TableCell>
                  <TableCell align="left">عملیات CRUD</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredMailboxes.map((box) => (
                  <TableRow key={box.id} hover>
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography
                          dir="ltr"
                          variant="body2"
                          sx={{
                            fontFamily: "monospace",
                            fontWeight: 700,
                            color: box.isActive ? "#1c3822" : "text.disabled",
                            textDecoration: box.isActive ? "none" : "line-through",
                          }}
                        >
                          {box.address}
                        </Typography>
                        <Tooltip title="کپی نشانی ایمیل">
                          <IconButton size="small" onClick={() => copyText(box.address, "نشانی ایمیل")}>
                            <ContentCopyIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                      {box.lastSyncError && (
                        <Typography variant="caption" color="warning.main" sx={{ display: "block", fontSize: "0.7rem" }}>
                          هشدار همگام‌سازی: {box.lastSyncError}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{box.displayName}</Typography>
                    </TableCell>
                    {!isScoped && (
                      <TableCell>
                        {box.adminUserId ? (
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {box.adminUserName || "مدیر"}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                              {roleLabel(box.adminUserRole)}
                              {box.adminUserEmail ? ` · ${box.adminUserEmail}` : ""}
                            </Typography>
                          </Box>
                        ) : (
                          <Chip label="صندوق عمومی / سازمانی" size="small" variant="outlined" />
                        )}
                      </TableCell>
                    )}
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                        <Chip
                          size="small"
                          label={`${new Intl.NumberFormat("fa-IR").format(box.totalMessages)} پیام`}
                          variant="outlined"
                        />
                        {box.unreadCount > 0 && (
                          <Chip
                            size="small"
                            color="secondary"
                            label={`${new Intl.NumberFormat("fa-IR").format(box.unreadCount)} خوانده‌نشده`}
                          />
                        )}
                      </Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                        {formatDateFa(box.lastSyncedAt)}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <FormControlLabel
                        sx={{ m: 0 }}
                        control={
                          <Switch
                            size="small"
                            color="success"
                            checked={box.isActive}
                            disabled={togglingId === box.id}
                            onChange={() => void handleToggleActive(box)}
                          />
                        }
                        label={
                          <Typography variant="caption" sx={{ fontWeight: 700, color: box.isActive ? "success.dark" : "text.secondary" }}>
                            {box.isActive ? "فعال" : "غیرفعال"}
                          </Typography>
                        }
                      />
                    </TableCell>
                    <TableCell align="left">
                      <Box sx={{ display: "inline-flex", gap: 0.5, flexWrap: "nowrap" }}>
                        <Tooltip title="مشاهده رمز، IMAP/SMTP و تست اتصال">
                          <IconButton size="small" color="info" onClick={() => void openDetailDialog(box)}>
                            <KeyIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="ویرایش آدرس، مالک، رمز و تنظیمات">
                          <IconButton size="small" color="primary" onClick={() => openEditDialog(box)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="حذف صندوق ایمیل">
                          <IconButton size="small" color="error" onClick={() => setDeleteTarget(box)}>
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>

      {/* Create / Edit Mailbox Dialog */}
      <Dialog open={formOpen} onClose={() => !savingForm && setFormOpen(false)} fullWidth maxWidth="sm" dir="rtl">
        <DialogTitle sx={{ fontWeight: 800 }}>
          {formState.mode === "create"
            ? `ساخت ایمیل سازمانی جدید (@${domain})`
            : `ویرایش ایمیل سازمانی (${formState.localPart}@${domain})`}
        </DialogTitle>
        <form onSubmit={handleSaveForm}>
          <DialogContent dividers>
            {formError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {formError}
              </Alert>
            )}

            <TextField
              fullWidth
              required
              margin="dense"
              label="شناسه ایمیل (قبل از @)"
              placeholder="mahdi"
              value={formState.localPart}
              onChange={(e) => setFormState((prev) => ({ ...prev, localPart: e.target.value }))}
              disabled={savingForm}
              helperText={
                formState.mode === "edit"
                  ? "فقط حروف کوچک انگلیسی، عدد، نقطه، خط تیره یا زیرخط. تغییر شناسه، نشانی ایمیل و نام کاربری IMAP/SMTP را تغییر می‌دهد."
                  : "فقط حروف کوچک انگلیسی، عدد، نقطه، خط تیره یا زیرخط (مثال: sales یا ali.aslani)"
              }
              slotProps={{
                htmlInput: { dir: "ltr", maxLength: 64 },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <Typography dir="ltr" variant="body2" sx={{ fontFamily: "monospace", color: "text.secondary" }}>
                        @{domain}
                      </Typography>
                    </InputAdornment>
                  ),
                },
              }}
            />

            <TextField
              fullWidth
              required
              margin="dense"
              label="نام نمایشی فرستنده"
              placeholder="مثلاً: محمد مهدی اسلانی"
              value={formState.displayName}
              onChange={(e) => setFormState((prev) => ({ ...prev, displayName: e.target.value }))}
              disabled={savingForm}
              slotProps={{ htmlInput: { maxLength: 128 } }}
            />

            <TextField
              select
              fullWidth
              margin="dense"
              label="تخصیص به مدیر"
              value={formState.adminUserId}
              onChange={(e) => {
                const nextId = e.target.value;
                const matchedAdmin = admins.find((a) => a.id === nextId);
                setFormState((prev) => ({
                  ...prev,
                  adminUserId: nextId,
                  displayName:
                    prev.mode === "create" && !prev.displayName.trim() && matchedAdmin
                      ? matchedAdmin.name
                      : prev.displayName,
                }));
              }}
              disabled={savingForm}
            >
              <MenuItem value="">صندوق عمومی / سازمانی (بدون مالک اختصاصی)</MenuItem>
              {admins.map((a) => (
                <MenuItem key={a.id} value={a.id}>
                  {a.name} — {roleLabel(a.role)} ({a.email}){!a.isActive ? " [غیرفعال]" : ""}
                </MenuItem>
              ))}
            </TextField>

            <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", mt: 1 }}>
              <TextField
                fullWidth
                margin="dense"
                label={formState.mode === "create" ? "رمز عبور اولیه ایمیل (اختیاری)" : "رمز عبور جدید (اختیاری)"}
                placeholder={
                  formState.mode === "create"
                    ? "خالی بگذارید تا رمز امن خودکار ساخته شود"
                    : "برای حفظ رمز فعلی خالی بگذارید (حداقل ۸ کاراکتر)"
                }
                value={formState.password}
                onChange={(e) => setFormState((prev) => ({ ...prev, password: e.target.value }))}
                disabled={savingForm}
                slotProps={{ htmlInput: { dir: "ltr", maxLength: 256 } }}
              />
              <Button
                type="button"
                variant="outlined"
                size="small"
                onClick={() => setFormState((prev) => ({ ...prev, password: generateReadablePassword() }))}
                disabled={savingForm}
                sx={{ mt: 1.25, whiteSpace: "nowrap", minHeight: 40 }}
              >
                تولید رمز تصادفی
              </Button>
            </Box>

            <FormControlLabel
              sx={{ mt: 1 }}
              control={
                <Switch
                  checked={formState.isActive}
                  onChange={(e) => setFormState((prev) => ({ ...prev, isActive: e.target.checked }))}
                  color="success"
                  disabled={savingForm}
                />
              }
              label="صندوق فعال باشد (اجازه دریافت/ارسال ایمیل و ورود در Dovecot/Postfix)"
            />

            <Accordion elevation={0} sx={{ mt: 1.5, border: "1px solid #e5e1d8", borderRadius: "8px !important" }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                  تنظیمات پیشرفته هاست و پورت سرور داخلی IMAP / SMTP (اختیاری)
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
                  در صورت خالی ماندن، مقادیر پیش‌فرض سرور ایمیل محلی (127.0.0.1 / {publicHost}) استفاده می‌شود.
                </Typography>
                <Grid container spacing={1.5}>
                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="IMAP Host"
                      placeholder="127.0.0.1"
                      value={formState.imapHost}
                      onChange={(e) => setFormState((prev) => ({ ...prev, imapHost: e.target.value }))}
                      slotProps={{ htmlInput: { dir: "ltr" } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="IMAP Port"
                      placeholder="993"
                      value={formState.imapPort}
                      onChange={(e) => setFormState((prev) => ({ ...prev, imapPort: e.target.value }))}
                      slotProps={{ htmlInput: { dir: "ltr" } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <TextField
                      select
                      fullWidth
                      size="small"
                      label="امنیت IMAP"
                      value={formState.imapSecure}
                      onChange={(e) => setFormState((prev) => ({ ...prev, imapSecure: e.target.value as FormState["imapSecure"] }))}
                    >
                      <MenuItem value="default">پیش‌فرض سرور</MenuItem>
                      <MenuItem value="true">SSL/TLS</MenuItem>
                      <MenuItem value="false">STARTTLS</MenuItem>
                    </TextField>
                  </Grid>

                  <Grid size={{ xs: 12, sm: 5 }}>
                    <TextField
                      fullWidth
                      size="small"
                      label="SMTP Host"
                      placeholder="127.0.0.1"
                      value={formState.smtpHost}
                      onChange={(e) => setFormState((prev) => ({ ...prev, smtpHost: e.target.value }))}
                      slotProps={{ htmlInput: { dir: "ltr" } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 3 }}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="SMTP Port"
                      placeholder="465"
                      value={formState.smtpPort}
                      onChange={(e) => setFormState((prev) => ({ ...prev, smtpPort: e.target.value }))}
                      slotProps={{ htmlInput: { dir: "ltr" } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 6, sm: 4 }}>
                    <TextField
                      select
                      fullWidth
                      size="small"
                      label="امنیت SMTP"
                      value={formState.smtpSecure}
                      onChange={(e) => setFormState((prev) => ({ ...prev, smtpSecure: e.target.value as FormState["smtpSecure"] }))}
                    >
                      <MenuItem value="default">پیش‌فرض سرور</MenuItem>
                      <MenuItem value="true">SSL/TLS (465)</MenuItem>
                      <MenuItem value="false">STARTTLS (587)</MenuItem>
                    </TextField>
                  </Grid>
                </Grid>
              </AccordionDetails>
            </Accordion>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)} disabled={savingForm}>
              انصراف
            </Button>
            <Button type="submit" variant="contained" disabled={savingForm}>
              {savingForm ? "در حال ذخیره…" : formState.mode === "create" ? "ایجاد صندوق ایمیل" : "ذخیره تغییرات"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onClose={() => !deleting && setDeleteTarget(null)} fullWidth maxWidth="xs" dir="rtl">
        <DialogTitle sx={{ fontWeight: 800, color: "error.main" }}>حذف صندوق ایمیل سازمانی</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5, lineHeight: 1.8 }}>
            آیا از حذف دائمی صندوق ایمیل{" "}
            <code dir="ltr" style={{ fontWeight: 700 }}>{deleteTarget?.address}</code> اطمینان دارید؟
          </Typography>
          <Alert severity="warning">
            با حذف این صندوق، احراز هویت IMAP/SMTP آن در Postfix و Dovecot متوقف شده و{" "}
            <strong>{new Intl.NumberFormat("fa-IR").format(deleteTarget?.totalMessages ?? 0)} پیام</strong> ثبت‌شده در پایگاه‌داده برای این صندوق حذف می‌شود. در صورت نیاز به حفظ سوابق، به‌جای حذف می‌توانید صندوق را «غیرفعال» کنید.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>
            انصراف
          </Button>
          <Button variant="contained" color="error" onClick={() => void handleConfirmDelete()} disabled={deleting}>
            {deleting ? "در حال حذف…" : "حذف قطعی صندوق"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Credentials & Diagnostics Dialog */}
      <Dialog
        open={Boolean(detailMailbox)}
        onClose={() => setDetailMailbox(null)}
        fullWidth
        maxWidth="md"
        dir="rtl"
      >
        <DialogTitle sx={{ fontWeight: 800 }}>
          مشخصات اتصال و رمز صندوق <span dir="ltr" style={{ fontFamily: "monospace" }}>{detailMailbox?.address}</span>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={26} />
            </Box>
          ) : detailSetup ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: "#faf9f5", border: "1px solid #ded9cd" }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                      اطلاعات ورود اپلیکیشن ایمیل
                    </Typography>
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                      <Typography variant="caption" color="text.secondary">نام کاربری:</Typography>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <code dir="ltr" style={{ fontWeight: 700 }}>{detailSetup.username}</code>
                        <IconButton size="small" onClick={() => copyText(detailSetup.username, "نام کاربری")}>
                          <ContentCopyIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Box>
                    </Box>
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                      <Typography variant="caption" color="text.secondary">رمز عبور ایمیل:</Typography>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <code dir="ltr" style={{ background: "#fff", border: "1px solid #ded9cd", padding: "2px 8px", borderRadius: 6 }}>
                          {revealPassword ? detailSetup.password : "••••••••••••••••"}
                        </code>
                        <IconButton size="small" onClick={() => setRevealPassword((v) => !v)}>
                          {revealPassword ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                        </IconButton>
                        <IconButton size="small" onClick={() => copyText(detailSetup.password, "رمز عبور ایمیل")}>
                          <ContentCopyIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Box>
                    </Box>

                    <Divider sx={{ my: 1.5 }} />
                    <form onSubmit={handleResetPasswordInDetail} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <TextField
                        size="small"
                        fullWidth
                        label="تغییر / بازنشانی رمز ایمیل"
                        placeholder="رمز جدید (حداقل ۸ کاراکتر) یا خالی=تصادفی"
                        value={customResetPassword}
                        onChange={(e) => setCustomResetPassword(e.target.value)}
                        slotProps={{ htmlInput: { dir: "ltr" } }}
                      />
                      <Button
                        type="submit"
                        size="small"
                        variant="contained"
                        disabled={resettingPassword}
                      >
                        {resettingPassword ? "…" : "بازنشانی و نمایش رمز جدید"}
                      </Button>
                    </form>
                  </Box>
                </Grid>

                <Grid size={{ xs: 12, md: 6 }}>
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: "#faf9f5", border: "1px solid #ded9cd", height: "100%" }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
                      پورت‌ها و سرورهای استاندارد
                    </Typography>
                    <Typography variant="caption" sx={{ display: "block", mb: 1 }}>
                      <strong>IMAP:</strong>{" "}
                      <code dir="ltr">{detailSetup.imap.host}:{detailSetup.imap.port}</code> ({detailSetup.imap.security})
                    </Typography>
                    <Typography variant="caption" sx={{ display: "block", mb: 1 }}>
                      <strong>POP3:</strong>{" "}
                      <code dir="ltr">{detailSetup.pop3.host}:{detailSetup.pop3.port}</code> ({detailSetup.pop3.security})
                    </Typography>
                    <Typography variant="caption" sx={{ display: "block", mb: 2 }}>
                      <strong>SMTP:</strong>{" "}
                      <code dir="ltr">{detailSetup.smtp.host}</code> — Port 465 (SSL) / 587 (STARTTLS)
                    </Typography>
                    <Button
                      fullWidth
                      variant="outlined"
                      size="small"
                      href={`/api/admin/mail/mobileconfig?mailboxId=${encodeURIComponent(detailSetup.mailboxId)}`}
                    >
                      دانلود پروفایل خودکار آیفون و مک (.mobileconfig)
                    </Button>
                  </Box>
                </Grid>
              </Grid>

              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 2 }}>
                <Button
                  size="small"
                  variant="outlined"
                  color="info"
                  startIcon={<WifiTetheringIcon />}
                  disabled={testingConn}
                  onClick={() => void handleTestConnectionInDetail()}
                >
                  {testingConn ? "در حال بررسی…" : "تست زنده اتصال IMAP / SMTP"}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<SyncIcon />}
                  disabled={syncingImap}
                  onClick={() => void handleSyncImapInDetail()}
                >
                  {syncingImap ? "در حال دریافت…" : "همگام‌سازی فوری از IMAP"}
                </Button>
              </Box>

              {testResult && (
                <Grid container spacing={1.5} sx={{ mt: 1.5 }}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Alert severity={testResult.imap.ok ? "success" : "warning"}>
                      <strong>IMAP ({testResult.imap.latencyMs}ms):</strong> {testResult.imap.message}
                    </Alert>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <Alert severity={testResult.smtp.ok ? "success" : "warning"}>
                      <strong>SMTP ({testResult.smtp.latencyMs}ms):</strong> {testResult.smtp.message}
                    </Alert>
                  </Grid>
                </Grid>
              )}
            </Box>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailMailbox(null)}>بستن</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
