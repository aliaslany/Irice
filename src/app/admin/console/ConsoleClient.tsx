"use client";

import dynamic from "next/dynamic";

const AdminConsole = dynamic(() => import("../../../components/admin/AdminConsole"), {
  ssr: false,
  loading: () => <p role="status">در حال آماده‌سازی پنل مدیریت…</p>,
});

export default function ConsoleClient() {
  return <AdminConsole />;
}
