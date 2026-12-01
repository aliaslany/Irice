"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminRole } from "../../../modules/admin/access";

export interface MailboxItem {
  id: string;
  adminUserId: string | null;
  adminUserName?: string | null;
  adminUserEmail?: string | null;
  adminUserRole?: string | null;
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
  unreadCount: number;
  totalMessages?: number;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminSummary {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive?: boolean;
  hasMailbox: boolean;
  mailboxCount?: number;
}

interface MailMsg {
  id: string;
  mailboxId: string;
  folder: string;
  direction: string;
  messageId: string | null;
  fromAddress: string;
  fromName: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  subject: string;
  snippet: string;
  textBody: string;
  htmlBody: string | null;
  attachmentsMeta: Array<{ filename: string; contentType: string; size: number }>;
  inReplyTo: string | null;
  isRead: boolean;
  isStarred: boolean;
  deliveryStatus: string;
  deliveryError: string | null;
  messageDate: string;
}

interface MailboxCredentials {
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

type Folder = "inbox" | "sent" | "trash";
type MainTab = "webmail" | "settings";
type ClientGuideTab = "apple" | "outlook" | "thunderbird" | "android";

function formatFaDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function MailClient({
  actor,
  initialMailboxes,
  initialAdmins,
  domain,
  publicHost,
}: {
  actor: { id: string; name: string; role: AdminRole };
  initialMailboxes: MailboxItem[];
  initialAdmins: AdminSummary[];
  domain: string;
  publicHost: string;
}) {
  const isSuperAdmin = actor.role === "admin";
  const [mailboxes, setMailboxes] = useState<MailboxItem[]>(initialMailboxes);
  const [admins, setAdmins] = useState<AdminSummary[]>(initialAdmins);
  const [selectedMailboxId, setSelectedMailboxId] = useState<string>(initialMailboxes[0]?.id ?? "");
  const [mainTab, setMainTab] = useState<MainTab>("webmail");
  const [folder, setFolder] = useState<Folder>("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [messages, setMessages] = useState<MailMsg[]>([]);
  const [counts, setCounts] = useState({ inboxUnread: 0, inboxTotal: 0, sentTotal: 0, trashTotal: 0 });
  const [selectedMessage, setSelectedMessage] = useState<MailMsg | null>(null);
  const [showHtmlBody, setShowHtmlBody] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Compose modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState("");
  const [composeCc, setComposeCc] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeInReplyTo, setComposeInReplyTo] = useState<string | undefined>(undefined);
  const [sendingMail, setSendingMail] = useState(false);

  // Banner feedback
  const [notice, setNotice] = useState<{ tone: "success" | "warning" | "error"; text: string } | null>(null);

  // Settings / Client Setup state
  const [clientSetup, setClientSetup] = useState<MailboxCredentials | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [clientGuide, setClientGuide] = useState<ClientGuideTab>("apple");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<{
    imap: { ok: boolean; latencyMs: number; message: string };
    smtp: { ok: boolean; latencyMs: number; message: string };
  } | null>(null);

  // Provisioning & Create Mailbox state (Super Admin)
  const [provisioning, setProvisioning] = useState(false);
  const [provisionedList, setProvisionedList] = useState<
    Array<{ address: string; displayName: string; initialPassword: string }>
  >([]);
  const [newBoxLocalPart, setNewBoxLocalPart] = useState("");
  const [newBoxDisplayName, setNewBoxDisplayName] = useState("");
  const [newBoxAdminId, setNewBoxAdminId] = useState<string>("");
  const [newBoxPassword, setNewBoxPassword] = useState("");
  const [creatingBox, setCreatingBox] = useState(false);

  // Advanced transport overrides
  const [advImapHost, setAdvImapHost] = useState("");
  const [advImapPort, setAdvImapPort] = useState("993");
  const [advSmtpHost, setAdvSmtpHost] = useState("");
  const [advSmtpPort, setAdvSmtpPort] = useState("587");
  const [advSmtpSecure, setAdvSmtpSecure] = useState(false);
  const [savingTransport, setSavingTransport] = useState(false);

  // Selected mailbox quick edit/delete (Super Admin)
  const [editBoxLocalPart, setEditBoxLocalPart] = useState("");
  const [editBoxDisplayName, setEditBoxDisplayName] = useState("");
  const [editBoxAdminId, setEditBoxAdminId] = useState("");
  const [editBoxActive, setEditBoxActive] = useState(true);
  const [savingBoxMeta, setSavingBoxMeta] = useState(false);
  const [deletingBox, setDeletingBox] = useState(false);

  const selectedMailbox = mailboxes.find((m) => m.id === selectedMailboxId) ?? null;

  const refreshMailboxes = useCallback(async () => {
    const res = await fetch("/api/admin/mail/mailboxes", { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.data) {
      setMailboxes(json.data.mailboxes);
      setAdmins(json.data.admins ?? []);
      if (!selectedMailboxId && json.data.mailboxes.length > 0) {
        setSelectedMailboxId(json.data.mailboxes[0].id);
      }
    }
  }, [selectedMailboxId]);

  const loadMessages = useCallback(async () => {
    if (!selectedMailboxId) {
      setMessages([]);
      return;
    }
    setLoadingMessages(true);
    try {
      const qs = new URLSearchParams({
        mailboxId: selectedMailboxId,
        folder,
        ...(searchQuery.trim() ? { q: searchQuery.trim() } : {}),
      });
      const res = await fetch(`/api/admin/mail/messages?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setMessages(json.data.messages);
        setCounts(json.data.counts);
      }
    } finally {
      setLoadingMessages(false);
    }
  }, [selectedMailboxId, folder, searchQuery]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    setSelectedMessage(null);
    setClientSetup(null);
    setShowPassword(false);
    setTestResult(null);
    const box = mailboxes.find((m) => m.id === selectedMailboxId);
    if (box) {
      setEditBoxLocalPart(box.localPart);
      setEditBoxDisplayName(box.displayName);
      setEditBoxAdminId(box.adminUserId ?? "");
      setEditBoxActive(box.isActive);
    }
  }, [selectedMailboxId, mailboxes]);

  const loadClientCredentials = useCallback(async () => {
    if (!selectedMailboxId) return;
    const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.data) {
      const setup = json.data as MailboxCredentials;
      setClientSetup(setup);
      setAdvImapHost(setup.serverConnect.imapHost);
      setAdvImapPort(String(setup.serverConnect.imapPort));
      setAdvSmtpHost(setup.serverConnect.smtpHost);
      setAdvSmtpPort(String(setup.serverConnect.smtpPort));
    }
  }, [selectedMailboxId]);

  useEffect(() => {
    if (mainTab === "settings" && selectedMailboxId && !clientSetup) {
      void loadClientCredentials();
    }
  }, [mainTab, selectedMailboxId, clientSetup, loadClientCredentials]);

  async function handleOpenMessage(msg: MailMsg) {
    setSelectedMessage(msg);
    setShowHtmlBody(Boolean(msg.htmlBody));
    if (!msg.isRead) {
      const res = await fetch(`/api/admin/mail/messages/${msg.id}?mailboxId=${encodeURIComponent(selectedMailboxId)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setSelectedMessage(json.data);
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isRead: true } : m)));
        setCounts((prev) => ({ ...prev, inboxUnread: Math.max(0, prev.inboxUnread - (msg.folder === "inbox" ? 1 : 0)) }));
      }
    }
  }

  async function handleSyncImap() {
    if (!selectedMailboxId) return;
    setSyncing(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "خطا در همگام‌سازی IMAP" });
        return;
      }
      if (json.data?.error) {
        setNotice({ tone: "warning", text: json.data.error });
      } else {
        const cnt = json.data?.syncedCount ?? 0;
        setNotice({
          tone: "success",
          text: cnt > 0 ? `${cnt} پیام جدید از سرور ایمیل دریافت شد.` : "صندوق شما کاملاً به‌روز است.",
        });
      }
      await Promise.all([loadMessages(), refreshMailboxes()]);
    } finally {
      setSyncing(false);
    }
  }

  async function handleSendMail(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMailboxId) return;
    setSendingMail(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/mail/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mailboxId: selectedMailboxId,
          to: composeTo,
          ...(composeCc.trim() ? { cc: composeCc.trim() } : {}),
          subject: composeSubject,
          textBody: composeBody,
          ...(composeInReplyTo ? { inReplyTo: composeInReplyTo } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "ارسال ایمیل با خطا مواجه شد." });
        return;
      }
      setIsComposeOpen(false);
      setComposeTo("");
      setComposeCc("");
      setComposeSubject("");
      setComposeBody("");
      setComposeInReplyTo(undefined);
      if (json.data?.warning) {
        setNotice({
          tone: json.data.deliveryStatus === "failed" ? "warning" : "success",
          text: json.data.warning,
        });
      } else {
        setNotice({ tone: "success", text: "ایمیل شما با موفقیت ارسال شد و در «ارسال‌شده‌ها» ذخیره گردید." });
      }
      setFolder("sent");
      await loadMessages();
    } finally {
      setSendingMail(false);
    }
  }

  async function handleMessagePatch(msg: MailMsg, patch: { isRead?: boolean; isStarred?: boolean; folder?: Folder }) {
    const res = await fetch(`/api/admin/mail/messages/${msg.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mailboxId: selectedMailboxId, ...patch }),
    });
    if (res.ok) {
      if (patch.folder && patch.folder !== folder) {
        setSelectedMessage(null);
      } else if (selectedMessage?.id === msg.id) {
        setSelectedMessage((prev) => (prev ? { ...prev, ...patch } : null));
      }
      await loadMessages();
    }
  }

  async function handleProvisionAll() {
    setProvisioning(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/mail/mailboxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "provision_all" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "خطا در ساخت خودکار ایمیل مدیران" });
        return;
      }
      const created = json.data?.created ?? [];
      setProvisionedList(created);
      setNotice({
        tone: "success",
        text:
          created.length > 0
            ? `${created.length} صندوق ایمیل سازمانی @${domain} ایجاد شد. رمزهای اولیه در کادر زیر قابل مشاهده و کپی است.`
            : "تمامی مدیران فعال هم‌اکنون دارای ایمیل سازمانی هستند.",
      });
      await refreshMailboxes();
    } finally {
      setProvisioning(false);
    }
  }

  async function handleCreateMailbox(e: React.FormEvent) {
    e.preventDefault();
    setCreatingBox(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/mail/mailboxes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          localPart: newBoxLocalPart,
          displayName: newBoxDisplayName,
          adminUserId: newBoxAdminId || null,
          ...(newBoxPassword.trim() ? { password: newBoxPassword.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "ایجاد صندوق ایمیل انجام نشد." });
        return;
      }
      const createdBox = json.data.mailbox as MailboxItem;
      setProvisionedList((prev) => [
        { address: createdBox.address, displayName: createdBox.displayName, initialPassword: json.data.initialPassword },
        ...prev,
      ]);
      setNewBoxLocalPart("");
      setNewBoxDisplayName("");
      setNewBoxPassword("");
      setNotice({ tone: "success", text: `ایمیل سازمانی ${createdBox.address} با موفقیت ایجاد شد.` });
      await refreshMailboxes();
      setSelectedMailboxId(createdBox.id);
    } finally {
      setCreatingBox(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMailboxId) return;
    setSavingPassword(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_password",
          ...(newPasswordInput.trim() ? { password: newPasswordInput.trim() } : {}),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "تغییر رمز ایمیل انجام نشد." });
        return;
      }
      setNewPasswordInput("");
      setShowPassword(true);
      await loadClientCredentials();
      setNotice({
        tone: "success",
        text: "رمز عبور ایمیل سازمانی به‌روزرسانی شد (برای وب‌میل و اپلیکیشن‌های IMAP/SMTP اعمال گردید).",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleSaveTransportOverrides(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMailboxId) return;
    setSavingTransport(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imapHost: advImapHost.trim() || null,
          imapPort: Number(advImapPort) || 993,
          smtpHost: advSmtpHost.trim() || null,
          smtpPort: Number(advSmtpPort) || 587,
          smtpSecure: advSmtpSecure,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "ذخیره تنظیمات سرور انجام نشد." });
        return;
      }
      setNotice({ tone: "success", text: "تنظیمات هاست و پورت IMAP/SMTP این صندوق ذخیره شد." });
      await Promise.all([refreshMailboxes(), loadClientCredentials()]);
    } finally {
      setSavingTransport(false);
    }
  }

  async function handleUpdateSelectedMailboxMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMailboxId) return;
    setSavingBoxMeta(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localPart: editBoxLocalPart.trim(),
          displayName: editBoxDisplayName.trim(),
          adminUserId: editBoxAdminId || null,
          isActive: editBoxActive,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "ویرایش مشخصات صندوق انجام نشد." });
        return;
      }
      setNotice({ tone: "success", text: `مشخصات صندوق ${json.data?.mailbox?.address ?? ""} به‌روزرسانی شد.` });
      await Promise.all([refreshMailboxes(), loadClientCredentials()]);
    } finally {
      setSavingBoxMeta(false);
    }
  }

  async function handleDeleteSelectedMailbox() {
    if (!selectedMailbox) return;
    if (!window.confirm(`آیا از حذف صندوق ${selectedMailbox.address} و پیام‌های ذخیره‌شده آن اطمینان دارید؟`)) {
      return;
    }
    setDeletingBox(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailbox.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: "error", text: json?.error?.message || "حذف صندوق انجام نشد." });
        return;
      }
      setNotice({ tone: "success", text: `صندوق ${selectedMailbox.address} حذف شد.` });
      const remaining = mailboxes.filter((m) => m.id !== selectedMailbox.id);
      setSelectedMailboxId(remaining[0]?.id ?? "");
      await refreshMailboxes();
    } finally {
      setDeletingBox(false);
    }
  }

  async function handleTestConnectivity() {
    if (!selectedMailboxId) return;
    setTestingConn(true);
    setTestResult(null);
    try {
      const res = await fetch(`/api/admin/mail/mailboxes/${selectedMailboxId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        setTestResult(json.data);
      } else {
        setNotice({ tone: "error", text: json?.error?.message || "تست اتصال با خطا مواجه شد." });
      }
    } finally {
      setTestingConn(false);
    }
  }

  function startReply(msg: MailMsg) {
    setComposeTo(msg.direction === "inbound" ? msg.fromAddress : msg.toAddresses.join(", "));
    setComposeCc("");
    setComposeSubject(msg.subject.startsWith("Re:") ? msg.subject : `Re: ${msg.subject}`);
    setComposeInReplyTo(msg.messageId ?? undefined);
    setComposeBody(`\n\n--- در پاسخ به ${msg.fromName || msg.fromAddress} ---\n${msg.textBody}`);
    setIsComposeOpen(true);
  }

  function copyValue(val: string, label: string) {
    void navigator.clipboard?.writeText(val);
    setNotice({ tone: "success", text: `«${label}» در کلیپ‌بورد کپی شد.` });
  }

  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Top Admin Mail Bar */}
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#1c3822] px-5 py-4 text-white shadow-md">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-2xl">
            📧
          </div>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight">
              سامانه ایمیل سازمانی از دست <span className="text-amber-300 font-mono text-sm">@{domain}</span>
            </h1>
            <p className="text-xs text-emerald-100/80">
              مدیریت مکاتبات رسمی، صندوق ورودی/خروجی مدیران و اتصال استاندارد IMAP / SMTP
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {mailboxes.length > 0 && (
            <select
              value={selectedMailboxId}
              onChange={(e) => setSelectedMailboxId(e.target.value)}
              aria-label="انتخاب صندوق ایمیل"
              dir="ltr"
              className="rounded-xl border border-white/25 bg-[#122616] px-3 py-2 text-xs font-mono font-bold text-white focus:outline-none"
            >
              {mailboxes.map((box) => (
                <option key={box.id} value={box.id}>
                  {box.address} {box.unreadCount > 0 ? `(${box.unreadCount})` : ""}
                </option>
              ))}
            </select>
          )}

          <a
            href="/admin/console"
            className="rounded-xl border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20 transition"
          >
            ← بازگشت به پنل مدیریت
          </a>
        </div>
      </header>

      {/* Main Mode Navigation */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ded9cd] bg-white px-4 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMainTab("webmail")}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
              mainTab === "webmail"
                ? "bg-[#274f24] text-white shadow-xs"
                : "text-[#5c574c] hover:bg-[#f5f2e9]"
            }`}
          >
            📬 صندوق ورودی و خروجی {counts.inboxUnread > 0 ? `(${counts.inboxUnread.toLocaleString("fa-IR")} جدید)` : ""}
          </button>
          <button
            type="button"
            onClick={() => setMainTab("settings")}
            className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition ${
              mainTab === "settings"
                ? "bg-[#274f24] text-white shadow-xs"
                : "text-[#5c574c] hover:bg-[#f5f2e9]"
            }`}
          >
            ⚙️ تنظیمات اپلیکیشن‌های ایمیل (IMAP/SMTP) و مدیریت صندوق‌ها
          </button>
        </div>

        {selectedMailbox && (
          <div className="text-xs text-[#5c574c] flex items-center gap-2">
            <span>صندوق فعال:</span>
            <strong dir="ltr" className="font-mono text-[#1c3822] bg-[#eae6dc] px-2 py-0.5 rounded-md">
              {selectedMailbox.address}
            </strong>
          </div>
        )}
      </div>

      {/* Feedback Alert */}
      {notice && (
        <div
          role="alert"
          className={`mb-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm font-medium ${
            notice.tone === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950"
              : notice.tone === "warning"
              ? "border-amber-300 bg-amber-50 text-amber-950"
              : "border-rose-300 bg-rose-50 text-rose-950"
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-bold opacity-70 hover:opacity-100">
            ✕
          </button>
        </div>
      )}

      {/* Provisioning credentials modal/banner when freshly created */}
      {provisionedList.length > 0 && (
        <div className="mb-6 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-emerald-950 text-sm sm:text-base">
              🔑 مشخصات صندوق‌های ایجادشده (قابل کپی برای ارسال به مدیران)
            </h2>
            <button
              type="button"
              onClick={() => setProvisionedList([])}
              className="text-xs text-emerald-800 underline"
            >
              بستن
            </button>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {provisionedList.map((item) => (
              <div key={item.address} className="rounded-xl bg-white border border-emerald-200 p-3 text-xs flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#1c1a17]">{item.displayName}</p>
                  <p dir="ltr" className="font-mono text-emerald-900 font-semibold">{item.address}</p>
                  <p className="text-[#5c574c] mt-0.5">
                    رمز ایمیل: <code dir="ltr" className="bg-stone-100 px-1.5 py-0.5 rounded font-mono text-stone-900">{item.initialPassword}</code>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(`${item.address} | رمز: ${item.initialPassword}`, item.address)}
                  className="rounded-lg bg-emerald-700 text-white px-2.5 py-1.5 font-semibold hover:bg-emerald-800"
                >
                  کپی
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State when zero mailboxes exist yet */}
      {mailboxes.length === 0 ? (
        <div className="rounded-2xl border border-[#ded9cd] bg-white p-8 text-center shadow-xs">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-4xl">
            ✉️
          </div>
          <h2 className="text-lg font-bold text-[#1c1a17]">
            هنوز صندوق ایمیل سازمانی (@{domain}) برای شما ثبت نشده است
          </h2>
          {isSuperAdmin ? (
            <div className="mt-3 max-w-xl mx-auto space-y-4">
              <p className="text-xs sm:text-sm text-[#5c574c] leading-relaxed">
                می‌توانید با یک کلیک برای تمامی مدیران فعلی سایت به علاوه نشانی‌های پایه <code dir="ltr">info@{domain}</code> و <code dir="ltr">support@{domain}</code> صندوق ایمیل بسازید.
              </p>
              <button
                type="button"
                onClick={handleProvisionAll}
                disabled={provisioning}
                className="rounded-xl bg-[#274f24] px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#1b3819] disabled:opacity-50 transition"
              >
                {provisioning ? "در حال ساخت صندوق‌ها…" : `⚡ ساخت خودکار ایمیل @${domain} برای تمام مدیران`}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#5c574c]">
              از مدیر ارشد سامانه بخواهید در بخش تنظیمات ایمیل، یک نشانی سازمانی <code dir="ltr">@{domain}</code> به حساب کاربری شما اختصاص دهد.
            </p>
          )}
        </div>
      ) : mainTab === "webmail" ? (
        /* ==================== WEBMAIL WORKSPACE ==================== */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Folders Column */}
          <aside className="lg:col-span-3 rounded-2xl border border-[#ded9cd] bg-white p-4 shadow-2xs space-y-3 h-fit">
            <button
              type="button"
              onClick={() => {
                setComposeTo("");
                setComposeCc("");
                setComposeSubject("");
                setComposeBody("");
                setComposeInReplyTo(undefined);
                setIsComposeOpen(true);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#274f24] px-4 py-3 text-sm font-bold text-white shadow-xs hover:bg-[#1b3819] transition"
            >
              <span>✏️</span>
              <span>نوشتن ایمیل جدید</span>
            </button>

            <nav className="space-y-1 text-xs sm:text-sm">
              {[
                { key: "inbox" as const, label: "صندوق ورودی (Inbox)", icon: "📥", count: counts.inboxUnread, total: counts.inboxTotal },
                { key: "sent" as const, label: "ارسال‌شده‌ها (Sent)", icon: "📤", count: 0, total: counts.sentTotal },
                { key: "trash" as const, label: "زباله‌دان (Trash)", icon: "🗑️", count: 0, total: counts.trashTotal },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setFolder(f.key);
                    setSelectedMessage(null);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 font-semibold transition ${
                    folder === f.key
                      ? "bg-[#274f24]/10 text-[#1c3c1a] font-bold"
                      : "text-[#4a453b] hover:bg-[#f5f2e9]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{f.icon}</span>
                    <span>{f.label}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    {f.count > 0 && (
                      <span className="rounded-full bg-[#c28834] px-2 py-0.5 text-[11px] font-bold text-white">
                        {f.count.toLocaleString("fa-IR")}
                      </span>
                    )}
                    <span className="text-[11px] text-[#5c574c]">{f.total.toLocaleString("fa-IR")}</span>
                  </span>
                </button>
              ))}
            </nav>

            <div className="border-t border-[#eae6dc] pt-3">
              <button
                type="button"
                onClick={handleSyncImap}
                disabled={syncing}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#ded9cd] bg-[#faf9f5] px-3 py-2 text-xs font-bold text-[#1c3822] hover:bg-[#eae6dc] transition disabled:opacity-50"
              >
                <span>🔄</span>
                <span>{syncing ? "در حال دریافت از سرور…" : "همگام‌سازی و دریافت از IMAP"}</span>
              </button>
              {selectedMailbox?.lastSyncedAt && (
                <p className="mt-1.5 text-[10px] text-center text-[#5c574c]">
                  آخرین همگام‌سازی: {formatFaDateTime(selectedMailbox.lastSyncedAt)}
                </p>
              )}
              {selectedMailbox?.lastSyncError && (
                <p className="mt-1.5 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[10px] text-amber-900 leading-relaxed">
                  {selectedMailbox.lastSyncError}
                </p>
              )}
            </div>
          </aside>

          {/* Messages List */}
          <section className="lg:col-span-4 rounded-2xl border border-[#ded9cd] bg-white overflow-hidden shadow-2xs flex flex-col max-h-[75vh]">
            <div className="border-b border-[#eae6dc] p-3 bg-[#faf9f5]">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در موضوع، فرستنده یا متن…"
                className="w-full rounded-xl border border-[#ded9cd] bg-white px-3 py-2 text-xs focus:border-[#274f24] focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#ebe6dc]">
              {loadingMessages ? (
                <p className="p-6 text-center text-xs text-[#5c574c]">در حال بارگذاری پیام‌ها…</p>
              ) : messages.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5c574c]">
                  <p className="text-2xl mb-2">📭</p>
                  <p>پیامی در این پوشه وجود ندارد.</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const active = selectedMessage?.id === msg.id;
                  const counterparty =
                    msg.direction === "outbound"
                      ? `به: ${msg.toAddresses.join("، ")}`
                      : msg.fromName || msg.fromAddress;
                  return (
                    <div
                      key={msg.id}
                      onClick={() => void handleOpenMessage(msg)}
                      className={`cursor-pointer p-3.5 transition ${
                        active
                          ? "bg-[#274f24]/10 border-r-4 border-[#274f24]"
                          : !msg.isRead
                          ? "bg-amber-50/40 hover:bg-[#f5f2e9]"
                          : "hover:bg-[#fcfbf9]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!msg.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-[#274f24]" />}
                          <span className={`truncate text-xs ${!msg.isRead ? "font-extrabold text-[#1c1a17]" : "font-semibold text-[#343028]"}`}>
                            {counterparty}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] text-[#5c574c]">{formatFaDateTime(msg.messageDate)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <p className={`truncate text-xs ${!msg.isRead ? "font-bold text-[#1c3822]" : "font-medium text-[#1c1a17]"}`}>
                          {msg.subject}
                        </p>
                        {msg.direction === "outbound" && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                              msg.deliveryStatus === "failed"
                                ? "bg-rose-100 text-rose-800"
                                : msg.deliveryStatus === "local_delivered"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {msg.deliveryStatus === "failed"
                              ? "خطای SMTP"
                              : msg.deliveryStatus === "local_delivered"
                              ? "تحویل داخلی"
                              : "ارسال شد"}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] text-[#5c574c]">{msg.snippet}</p>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Message Reading Pane */}
          <section className="lg:col-span-5 rounded-2xl border border-[#ded9cd] bg-white p-5 shadow-2xs min-h-[50vh] flex flex-col">
            {!selectedMessage ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#5c574c] p-6">
                <span className="text-4xl mb-3">📩</span>
                <p className="text-sm font-semibold">یک پیام را از لیست انتخاب کنید</p>
                <p className="text-xs mt-1">یا از دکمه «نوشتن ایمیل جدید» پیام تازه‌ای ارسال فرمایید.</p>
              </div>
            ) : (
              <>
                <div className="border-b border-[#eae6dc] pb-4 mb-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#1c1a17]">{selectedMessage.subject}</h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startReply(selectedMessage)}
                        className="rounded-lg bg-[#274f24] px-3 py-1 text-xs font-bold text-white hover:bg-[#1b3819]"
                      >
                        ↩️ پاسخ
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleMessagePatch(selectedMessage, { isStarred: !selectedMessage.isStarred })
                        }
                        className="rounded-lg border border-[#ded9cd] px-2.5 py-1 text-xs font-bold hover:bg-[#f5f2e9]"
                      >
                        {selectedMessage.isStarred ? "★ ستاره‌دار" : "☆ ستاره"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleMessagePatch(selectedMessage, {
                            folder: selectedMessage.folder === "trash" ? "inbox" : "trash",
                          })
                        }
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100"
                      >
                        {selectedMessage.folder === "trash" ? "حذف همیشگی" : "🗑️ حذف"}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-[#5c574c]">
                    <p>
                      <span className="font-semibold">از: </span>
                      <span className="text-[#1c1a17] font-bold">
                        {selectedMessage.fromName ? `${selectedMessage.fromName} ` : ""}
                        <span dir="ltr" className="font-mono">&lt;{selectedMessage.fromAddress}&gt;</span>
                      </span>
                    </p>
                    <p>
                      <span className="font-semibold">به: </span>
                      <span dir="ltr" className="font-mono text-[#1c1a17]">
                        {selectedMessage.toAddresses.join(", ")}
                      </span>
                    </p>
                    {selectedMessage.ccAddresses.length > 0 && (
                      <p>
                        <span className="font-semibold">رونوشت (CC): </span>
                        <span dir="ltr" className="font-mono">{selectedMessage.ccAddresses.join(", ")}</span>
                      </p>
                    )}
                    <p>
                      <span className="font-semibold">زمان: </span>
                      <span>{formatFaDateTime(selectedMessage.messageDate)}</span>
                    </p>
                  </div>

                  {selectedMessage.deliveryError && (
                    <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-900">
                      ⚠️ خطای ارسال SMTP: {selectedMessage.deliveryError}
                    </div>
                  )}

                  {selectedMessage.attachmentsMeta.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {selectedMessage.attachmentsMeta.map((att, idx) => (
                        <span
                          key={idx}
                          className="rounded-md bg-[#f5f2e9] border border-[#ded9cd] px-2 py-1 text-[11px] font-medium"
                        >
                          📎 {att.filename} ({Math.max(1, Math.round(att.size / 1024))} KB)
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {selectedMessage.htmlBody && (
                  <div className="mb-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowHtmlBody((v) => !v)}
                      className="text-[11px] font-semibold text-[#274f24] underline"
                    >
                      {showHtmlBody ? "نمایش متن ساده" : "نمایش نسخه گرافیکی (HTML)"}
                    </button>
                  </div>
                )}

                {selectedMessage.htmlBody && showHtmlBody ? (
                  <iframe
                    sandbox=""
                    title="محتوای ایمیل"
                    srcDoc={`<!doctype html><html dir="auto"><head><meta charset="utf-8"><style>body{font-family:Tahoma,Arial,sans-serif;font-size:13px;line-height:1.7;margin:8px;color:#1c1a17;}</style></head><body>${selectedMessage.htmlBody}</body></html>`}
                    className="w-full flex-1 min-h-72 rounded-xl border border-[#eae6dc] bg-white"
                  />
                ) : (
                  <div dir="auto" className="whitespace-pre-wrap text-sm leading-relaxed text-[#1c1a17]">
                    {selectedMessage.textBody || "(بدون متن)"}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      ) : (
        /* ==================== SETTINGS, CLIENT APPS & MANAGEMENT ==================== */
        <div className="space-y-6">
          {/* 1. External Email Client Connection Settings */}
          {selectedMailbox && (
            <section className="rounded-2xl border border-[#ded9cd] bg-white p-5 sm:p-6 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eae6dc] pb-4 mb-5">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#1c1a17]">
                    📱 اتصال صندوق <span dir="ltr" className="font-mono text-[#274f24]">{selectedMailbox.address}</span> به اپلیکیشن‌های ایمیل‌رسان
                  </h2>
                  <p className="text-xs text-[#5c574c] mt-1">
                    این اطلاعات را در Outlook، Apple Mail (آیفون/مک)، Thunderbird، Gmail یا اپلیکیشن‌های ایمیل اندروید وارد کنید.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/admin/mail/mobileconfig?mailboxId=${encodeURIComponent(selectedMailbox.id)}`}
                    className="rounded-xl border border-[#274f24] bg-[#274f24]/5 px-3.5 py-2 text-xs font-bold text-[#1c3822] hover:bg-[#274f24]/15 transition"
                  >
                    🍎 دانلود پروفایل خودکار آیفون و مک (.mobileconfig)
                  </a>
                  <button
                    type="button"
                    onClick={handleTestConnectivity}
                    disabled={testingConn}
                    className="rounded-xl bg-[#0284c7] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0369a1] transition disabled:opacity-50"
                  >
                    {testingConn ? "در حال بررسی…" : "🩺 تست زنده اتصال IMAP / SMTP"}
                  </button>
                </div>
              </div>

              {testResult && (
                <div className="mb-5 grid gap-3 sm:grid-cols-2">
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      testResult.imap.ok ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-amber-300 bg-amber-50 text-amber-950"
                    }`}
                  >
                    <p className="font-bold mb-1">
                      {testResult.imap.ok ? "✅ IMAP فعال و متصل" : "⚠️ وضعیت IMAP"} ({testResult.imap.latencyMs}ms)
                    </p>
                    <p>{testResult.imap.message}</p>
                  </div>
                  <div
                    className={`rounded-xl border p-3.5 text-xs ${
                      testResult.smtp.ok ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-amber-300 bg-amber-50 text-amber-950"
                    }`}
                  >
                    <p className="font-bold mb-1">
                      {testResult.smtp.ok ? "✅ SMTP فعال و متصل" : "⚠️ وضعیت SMTP"} ({testResult.smtp.latencyMs}ms)
                    </p>
                    <p>{testResult.smtp.message}</p>
                  </div>
                </div>
              )}

              {clientSetup ? (
                <div className="grid gap-5 md:grid-cols-2">
                  {/* Credentials Table */}
                  <div className="space-y-3 rounded-xl border border-[#ded9cd] bg-[#faf9f5] p-4 text-xs">
                    <h3 className="font-bold text-sm text-[#1c3822]">مشخصات ورود (Credentials)</h3>
                    <div className="flex items-center justify-between border-b border-[#eae6dc] pb-2">
                      <span className="text-[#5c574c]">آدرس ایمیل / نام کاربری:</span>
                      <div className="flex items-center gap-2">
                        <code dir="ltr" className="font-mono font-bold text-[#1c1a17]">{clientSetup.username}</code>
                        <button type="button" onClick={() => copyValue(clientSetup.username, "نام کاربری")} className="text-[#274f24] font-bold underline">
                          کپی
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-b border-[#eae6dc] pb-2">
                      <span className="text-[#5c574c]">رمز عبور اپلیکیشن ایمیل:</span>
                      <div className="flex items-center gap-2">
                        <code dir="ltr" className="font-mono font-bold bg-white border border-[#ded9cd] px-2 py-0.5 rounded">
                          {showPassword ? clientSetup.password : "••••••••••••••••"}
                        </code>
                        <button type="button" onClick={() => setShowPassword((v) => !v)} className="text-[#0284c7] font-bold underline">
                          {showPassword ? "مخفی" : "نمایش"}
                        </button>
                        <button type="button" onClick={() => copyValue(clientSetup.password, "رمز ایمیل")} className="text-[#274f24] font-bold underline">
                          کپی
                        </button>
                      </div>
                    </div>
                    <form onSubmit={handleResetPassword} className="pt-2 flex flex-wrap gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        placeholder="رمز دلخواه جدید (حداقل ۸ کاراکتر) یا خالی برای رمز تصادفی"
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        className="flex-1 min-w-48 rounded-lg border border-[#ded9cd] bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="rounded-lg bg-[#274f24] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1b3819]"
                      >
                        {savingPassword ? "…" : "تغییر / بازنشانی رمز"}
                      </button>
                    </form>
                  </div>

                  {/* Ports & Servers Table */}
                  <div className="space-y-2.5 rounded-xl border border-[#ded9cd] bg-[#faf9f5] p-4 text-xs">
                    <h3 className="font-bold text-sm text-[#1c3822]">مشخصات سرورهای IMAP / POP3 / SMTP</h3>
                    <div className="grid grid-cols-3 gap-2 border-b border-[#eae6dc] pb-2 font-semibold">
                      <span>سرور ورودی (IMAP):</span>
                      <code dir="ltr" className="font-mono text-[#1c1a17]">{clientSetup.imap.host}</code>
                      <span dir="ltr" className="font-mono text-left text-emerald-800">Port {clientSetup.imap.port} ({clientSetup.imap.security})</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 border-b border-[#eae6dc] pb-2 font-semibold">
                      <span>ورودی جایگزین (POP3):</span>
                      <code dir="ltr" className="font-mono text-[#1c1a17]">{clientSetup.pop3.host}</code>
                      <span dir="ltr" className="font-mono text-left text-emerald-800">Port {clientSetup.pop3.port} ({clientSetup.pop3.security})</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 border-b border-[#eae6dc] pb-2 font-semibold">
                      <span>سرور ارسالی (SMTP SSL):</span>
                      <code dir="ltr" className="font-mono text-[#1c1a17]">{clientSetup.smtp.host}</code>
                      <span dir="ltr" className="font-mono text-left text-emerald-800">Port 465 (SSL/TLS)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 font-semibold">
                      <span>ارسالی STARTTLS:</span>
                      <code dir="ltr" className="font-mono text-[#1c1a17]">{clientSetup.smtp.host}</code>
                      <span dir="ltr" className="font-mono text-left text-sky-800">Port 587 (STARTTLS)</span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#5c574c]">در حال دریافت مشخصات اتصال…</p>
              )}

              {/* App Guides Tabs */}
              <div className="mt-5 rounded-xl border border-[#eae6dc] p-4 bg-[#fcfbf9]">
                <div className="flex flex-wrap gap-2 mb-3">
                  {[
                    { id: "apple" as const, label: "🍎 Apple Mail (iPhone / Mac)" },
                    { id: "outlook" as const, label: "📘 Microsoft Outlook" },
                    { id: "thunderbird" as const, label: "🕊️ Thunderbird" },
                    { id: "android" as const, label: "🤖 Android / Gmail App" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setClientGuide(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        clientGuide === tab.id ? "bg-[#274f24] text-white" : "bg-[#eae6dc] text-[#343028]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-[#444037] leading-relaxed">
                  {clientGuide === "apple" && (
                    <p>
                      راحت‌ترین روش در آیفون، آیپد و مک کلیک روی دکمه <strong>«دانلود پروفایل خودکار (.mobileconfig)»</strong> در بالا است. پس از دانلود، به Settings ← Profile Downloaded رفته و Install را بزنید؛ فقط رمز عبور ایمیل را وارد نمایید. یا به صورت دستی در <strong>Settings → Mail → Accounts → Add Account → Other → Add Mail Account</strong> هاست ورودی و خروجی را روی <code dir="ltr">{publicHost}</code> تنظیم کنید.
                    </p>
                  )}
                  {clientGuide === "outlook" && (
                    <p>
                      در Outlook گزینه <strong>Add Account → Manual Setup / Advanced Setup → IMAP</strong> را انتخاب نمایید. Server ورودی: <code dir="ltr">{publicHost}</code> پورت <code dir="ltr">993 (SSL/TLS)</code> و سرور خروجی: <code dir="ltr">{publicHost}</code> پورت <code dir="ltr">465 (SSL/TLS)</code> یا <code dir="ltr">587 (STARTTLS)</code> را با نام کاربری کامل (<code dir="ltr">{selectedMailbox.address}</code>) وارد کنید.
                    </p>
                  )}
                  {clientGuide === "thunderbird" && (
                    <p>
                      در Mozilla Thunderbird بخش <strong>Account Settings → Account Actions → Add Mail Account</strong> نام، ایمیل کامل (<code dir="ltr">{selectedMailbox.address}</code>) و رمز اپلیکیشن را وارد کرده و روی Configure manually بزنید تا IMAP روی <code dir="ltr">{publicHost}:993</code> (SSL/TLS - Normal password) و SMTP روی <code dir="ltr">{publicHost}:465</code> تنظیم شود.
                    </p>
                  )}
                  {clientGuide === "android" && (
                    <p>
                      در اپلیکیشن Gmail یا BlueMail / FairEmail گزینه <strong>Add Account → Other (IMAP)</strong> را انتخاب کرده، نشانی کامل و رمز را وارد نمایید، نوع امنیت Incoming را <strong>SSL/TLS (پورت 993)</strong> و Outgoing را <strong>SSL/TLS (پورت 465)</strong> روی هاست <code dir="ltr">{publicHost}</code> تنظیم نمایید.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 2. Super Admin Management: Provision & Server Transport Overrides + DNS Setup */}
          {isSuperAdmin && (
            <>
              <section className="rounded-2xl border border-[#ded9cd] bg-white p-5 sm:p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eae6dc] pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-[#1c1a17]">
                      👥 مدیریت صندوق‌های ایمیل مدیران و نشانی‌های سازمانی (@{domain})
                    </h2>
                    <p className="text-xs text-[#5c574c] mt-0.5">
                      هر مدیر پس از تخصیص ایمیل سازمانی می‌تواند در حساب خودش صندوق را مشاهده کرده و آن را به اپ موبایل متصل کند.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="/admin/console#/users?tab=mailboxes"
                      className="rounded-xl border border-[#274f24] bg-white px-3.5 py-2 text-xs font-bold text-[#274f24] hover:bg-[#274f24]/10 transition"
                    >
                      جدول کامل CRUD ایمیل‌ها در پنل کاربران
                    </a>
                    <button
                      type="button"
                      onClick={handleProvisionAll}
                      disabled={provisioning}
                      className="rounded-xl bg-[#c28834] px-4 py-2 text-xs font-bold text-white hover:bg-[#a67126] transition disabled:opacity-50"
                    >
                      {provisioning ? "در حال بررسی…" : "⚡ ایجاد خودکار ایمیل برای مدیران بدون صندوق"}
                    </button>
                  </div>
                </div>

                {/* Create Custom Mailbox Form */}
                <form onSubmit={handleCreateMailbox} className="grid gap-3 sm:grid-cols-5 items-end bg-[#faf9f5] p-4 rounded-xl border border-[#ded9cd]">
                  <div>
                    <label className="block text-xs font-bold mb-1">شناسه ایمیل (قبل از @)</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      placeholder="sales"
                      value={newBoxLocalPart}
                      onChange={(e) => setNewBoxLocalPart(e.target.value)}
                      className="w-full rounded-lg border border-[#ded9cd] bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">نام نمایشی فرستنده</label>
                    <input
                      type="text"
                      required
                      placeholder="فروش از دست"
                      value={newBoxDisplayName}
                      onChange={(e) => setNewBoxDisplayName(e.target.value)}
                      className="w-full rounded-lg border border-[#ded9cd] bg-white px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">تخصیص به مدیر (اختیاری)</label>
                    <select
                      value={newBoxAdminId}
                      onChange={(e) => setNewBoxAdminId(e.target.value)}
                      className="w-full rounded-lg border border-[#ded9cd] bg-white px-2.5 py-2 text-xs"
                    >
                      <option value="">صندوق عمومی / سازمانی</option>
                      {admins.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">رمز اولیه (یا خالی=خودکار)</label>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="حداقل ۸ کاراکتر"
                      value={newBoxPassword}
                      onChange={(e) => setNewBoxPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#ded9cd] bg-white px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingBox}
                    className="rounded-lg bg-[#274f24] px-4 py-2 text-xs font-bold text-white hover:bg-[#1b3819] disabled:opacity-50"
                  >
                    {creatingBox ? "…" : "+ افزودن ایمیل"}
                  </button>
                </form>

                {/* Edit / Rename / Reassign / Delete Selected Mailbox */}
                {selectedMailbox && (
                  <form onSubmit={handleUpdateSelectedMailboxMeta} className="rounded-xl border border-[#ded9cd] bg-[#faf9f5] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-[#1c3822]">
                        ویرایش یا حذف صندوق انتخاب‌شده (<span dir="ltr" className="font-mono">{selectedMailbox.address}</span>)
                      </h3>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSelectedMailbox()}
                        disabled={deletingBox}
                        className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                      >
                        {deletingBox ? "در حال حذف…" : "🗑️ حذف این صندوق"}
                      </button>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-5 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">شناسه ایمیل (قبل از @)</label>
                        <input
                          type="text"
                          required
                          dir="ltr"
                          value={editBoxLocalPart}
                          onChange={(e) => setEditBoxLocalPart(e.target.value)}
                          className="w-full rounded-lg border border-[#ded9cd] bg-white px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">نام نمایشی فرستنده</label>
                        <input
                          type="text"
                          required
                          value={editBoxDisplayName}
                          onChange={(e) => setEditBoxDisplayName(e.target.value)}
                          className="w-full rounded-lg border border-[#ded9cd] bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">مدیر متصل</label>
                        <select
                          value={editBoxAdminId}
                          onChange={(e) => setEditBoxAdminId(e.target.value)}
                          className="w-full rounded-lg border border-[#ded9cd] bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="">صندوق عمومی / سازمانی</option>
                          {admins.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.role})
                            </option>
                          ))}
                        </select>
                      </div>
                      <label className="flex items-center gap-1.5 text-xs font-semibold pb-1.5">
                        <input
                          type="checkbox"
                          checked={editBoxActive}
                          onChange={(e) => setEditBoxActive(e.target.checked)}
                        />
                        صندوق فعال است
                      </label>
                      <button
                        type="submit"
                        disabled={savingBoxMeta}
                        className="rounded-lg bg-[#274f24] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1b3819] disabled:opacity-50"
                      >
                        {savingBoxMeta ? "…" : "ذخیره تغییرات صندوق"}
                      </button>
                    </div>
                  </form>
                )}

                {/* Advanced Internal Server Host Override for Selected Mailbox */}
                {selectedMailbox && (
                  <form onSubmit={handleSaveTransportOverrides} className="rounded-xl border border-[#eae6dc] p-4 space-y-3">
                    <h3 className="text-xs font-bold text-[#1c3822]">
                      تنظیمات هاست داخلی وب‌میل برای صندوق <span dir="ltr" className="font-mono">{selectedMailbox.address}</span>
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-5 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">IMAP Host (وب‌میل)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={advImapHost}
                          onChange={(e) => setAdvImapHost(e.target.value)}
                          placeholder="127.0.0.1"
                          className="w-full rounded-lg border border-[#ded9cd] px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">IMAP Port</label>
                        <input
                          type="number"
                          dir="ltr"
                          value={advImapPort}
                          onChange={(e) => setAdvImapPort(e.target.value)}
                          className="w-full rounded-lg border border-[#ded9cd] px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">SMTP Host (وب‌میل)</label>
                        <input
                          type="text"
                          dir="ltr"
                          value={advSmtpHost}
                          onChange={(e) => setAdvSmtpHost(e.target.value)}
                          placeholder="127.0.0.1"
                          className="w-full rounded-lg border border-[#ded9cd] px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold mb-1">SMTP Port</label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            dir="ltr"
                            value={advSmtpPort}
                            onChange={(e) => setAdvSmtpPort(e.target.value)}
                            className="w-20 rounded-lg border border-[#ded9cd] px-2.5 py-1.5 text-xs font-mono"
                          />
                          <label className="flex items-center gap-1 text-[11px]">
                            <input
                              type="checkbox"
                              checked={advSmtpSecure}
                              onChange={(e) => setAdvSmtpSecure(e.target.checked)}
                            />
                            SSL
                          </label>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={savingTransport}
                        className="rounded-lg border border-[#274f24] px-3 py-1.5 text-xs font-bold text-[#274f24] hover:bg-[#274f24]/10"
                      >
                        {savingTransport ? "…" : "ذخیره هاست صندوق"}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* 3. DNS & VPS Mail Server Provisioning Guide */}
              <section className="rounded-2xl border border-[#ded9cd] bg-white p-5 sm:p-6 shadow-2xs">
                <h2 className="text-base font-extrabold text-[#1c1a17] mb-2">
                  🌐 رکوردهای DNS و راه‌اندازی سرور ایمیل واقعی روی VPS (Postfix + Dovecot + OpenDKIM)
                </h2>
                <p className="text-xs text-[#5c574c] mb-4 leading-relaxed">
                  برای دریافت ایمیل از اینترنت (Gmail، مشتریان و...) و امکان اتصال اپلیکیشن‌های موبایل به <code dir="ltr">{publicHost}</code>، رکوردهای زیر را در پنل DNS دامنه (مثلاً Cloudflare با وضعیت DNS Only) ثبت کرده و اسکریپت خودکار <code dir="ltr">sudo bash deploy/setup-mail.sh</code> را روی سرور اجرا کنید:
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse border border-[#ded9cd]">
                    <thead className="bg-[#eae6dc]">
                      <tr>
                        <th className="border border-[#ded9cd] p-2.5 text-right">نوع رکورد</th>
                        <th className="border border-[#ded9cd] p-2.5 text-right">نام (Name)</th>
                        <th className="border border-[#ded9cd] p-2.5 text-right">مقدار (Value)</th>
                        <th className="border border-[#ded9cd] p-2.5 text-right">توضیح</th>
                      </tr>
                    </thead>
                    <tbody dir="ltr" className="font-mono text-[11px]">
                      <tr>
                        <td className="border border-[#ded9cd] p-2 font-bold">A</td>
                        <td className="border border-[#ded9cd] p-2">mail</td>
                        <td className="border border-[#ded9cd] p-2">85.198.53.63</td>
                        <td dir="rtl" className="border border-[#ded9cd] p-2 font-sans">بدون پروکسی (DNS Only در کلودفلر)</td>
                      </tr>
                      <tr>
                        <td className="border border-[#ded9cd] p-2 font-bold">MX</td>
                        <td className="border border-[#ded9cd] p-2">@</td>
                        <td className="border border-[#ded9cd] p-2">10 {publicHost}</td>
                        <td dir="rtl" className="border border-[#ded9cd] p-2 font-sans">مسیر دریافت ایمیل‌های {domain}</td>
                      </tr>
                      <tr>
                        <td className="border border-[#ded9cd] p-2 font-bold">TXT (SPF)</td>
                        <td className="border border-[#ded9cd] p-2">@</td>
                        <td className="border border-[#ded9cd] p-2">v=spf1 a mx ip4:85.198.53.63 ~all</td>
                        <td dir="rtl" className="border border-[#ded9cd] p-2 font-sans">مجوز ارسال از IP سرور</td>
                      </tr>
                      <tr>
                        <td className="border border-[#ded9cd] p-2 font-bold">TXT (DMARC)</td>
                        <td className="border border-[#ded9cd] p-2">_dmarc</td>
                        <td className="border border-[#ded9cd] p-2">v=DMARC1; p=quarantine; rua=mailto:admin@{domain}</td>
                        <td dir="rtl" className="border border-[#ded9cd] p-2 font-sans">جلوگیری از اسپم و جعل</td>
                      </tr>
                      <tr>
                        <td className="border border-[#ded9cd] p-2 font-bold">TXT (DKIM)</td>
                        <td className="border border-[#ded9cd] p-2">mail._domainkey</td>
                        <td dir="rtl" className="border border-[#ded9cd] p-2 font-sans" colSpan={2}>
                          خروجی کلید عمومی تولیدشده توسط اسکریپت <code>deploy/setup-mail.sh</code>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* Compose Email Modal */}
      {isComposeOpen && selectedMailbox && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-[#ded9cd] bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#eae6dc] pb-3 mb-4">
              <h3 className="text-base font-extrabold text-[#1c1a17]">
                ✉️ ارسال ایمیل از <span dir="ltr" className="font-mono text-[#274f24]">{selectedMailbox.address}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="text-lg font-bold text-[#5c574c] hover:text-[#1c1a17]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendMail} className="space-y-3.5 text-xs sm:text-sm">
              {mailboxes.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-[#5c574c]">ارسال سریع به همکاران:</span>
                  {mailboxes
                    .filter((b) => b.id !== selectedMailbox.id)
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() =>
                          setComposeTo((prev) =>
                            prev ? (prev.includes(b.address) ? prev : `${prev}, ${b.address}`) : b.address,
                          )
                        }
                        dir="ltr"
                        className="rounded-md bg-[#eae6dc] px-2 py-0.5 font-mono text-[#1c3822] hover:bg-[#ded9cd]"
                      >
                        +{b.address}
                      </button>
                    ))}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1">گیرنده (To):</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  placeholder="customer@example.com, colleague@azdast.ir"
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  className="w-full rounded-xl border border-[#ded9cd] bg-[#faf9f5] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#274f24] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">رونوشت (CC - اختیاری):</label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="manager@azdast.ir"
                  value={composeCc}
                  onChange={(e) => setComposeCc(e.target.value)}
                  className="w-full rounded-xl border border-[#ded9cd] bg-[#faf9f5] px-3 py-2 text-xs font-mono focus:bg-white focus:border-[#274f24] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">موضوع (Subject):</label>
                <input
                  type="text"
                  required
                  placeholder="موضوع مکاتبه…"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  className="w-full rounded-xl border border-[#ded9cd] bg-[#faf9f5] px-3 py-2 text-xs focus:bg-white focus:border-[#274f24] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">متن پیام:</label>
                <textarea
                  required
                  rows={8}
                  placeholder="متن ایمیل را اینجا بنویسید…"
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  className="w-full rounded-xl border border-[#ded9cd] bg-[#faf9f5] p-3 text-xs sm:text-sm leading-relaxed focus:bg-white focus:border-[#274f24] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-[#eae6dc] pt-3">
                <button
                  type="button"
                  onClick={() => setIsComposeOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-[#5c574c] hover:bg-[#f5f2e9]"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={sendingMail}
                  className="rounded-xl bg-[#274f24] px-6 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-[#1b3819] disabled:opacity-50"
                >
                  {sendingMail ? "در حال ارسال…" : "📤 ارسال ایمیل"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
