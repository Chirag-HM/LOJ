import type { Metadata } from "next";
import { AdminReportsClient } from "@/components/AdminReportsClient";

export const metadata: Metadata = {
  title: "Admin · Reports Moderation",
  robots: { index: false, follow: false }
};

export default function AdminReportsPage() {
  return <AdminReportsClient />;
}
