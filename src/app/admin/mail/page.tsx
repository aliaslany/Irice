import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { canAdmin } from "../../../modules/admin/access";
import { listAccessibleMailboxes } from "../../../modules/mail/service";
import { getAdminIdentity } from "../../lib/admin";
import { MailClient } from "./MailClient";

export const metadata: Metadata = {
  title: "صندوق ایمیل سازمانی | مدیریت از دست",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AdminMailPage() {
  const identity = await getAdminIdentity();
  if (!identity) redirect("/admin/login");
  if (!canAdmin(identity.role, "mail", "list")) redirect("/admin/console");

  const initial = await listAccessibleMailboxes(identity);

  return (
    <div dir="rtl" className="min-h-screen bg-[#f1efe8] text-[#1c1a17]">
      <MailClient
        actor={{ id: identity.id, name: identity.name, role: identity.role }}
        initialMailboxes={initial.mailboxes.map((m) => ({
          ...m,
          lastSyncedAt: m.lastSyncedAt ? m.lastSyncedAt.toISOString() : null,
          createdAt: m.createdAt.toISOString(),
          updatedAt: m.updatedAt.toISOString(),
        }))}
        initialAdmins={initial.admins}
        domain={initial.domain}
        publicHost={initial.publicHost}
      />
    </div>
  );
}
