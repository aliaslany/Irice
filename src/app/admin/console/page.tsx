import type { Metadata } from "next";
import ConsoleClient from "./ConsoleClient";

export const metadata: Metadata = {
  title: "پنل مدیریت",
  robots: { index: false, follow: false },
};

export default function AdminConsolePage() {
  return <ConsoleClient />;
}
