import type { Metadata } from "next";
import { ReportsClient } from "@/components/ReportsClient";

export const metadata: Metadata = {
  title: "Server 248 Reports · Feed & Analyzer",
  description: "Shared Server 248 battle report feed with K/D analysis, alliance CSV imports, power tracking, and local-only screenshot vault."
};

export default function ReportsPage() {
  return <ReportsClient />;
}
