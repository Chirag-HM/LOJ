import { ReportsClient } from "@/components/ReportsClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Reports",
  description: "Shared Server 248 battle report feed with K/D analysis, alliance CSV imports, power tracker, and private screenshot vault.",
  path: "/reports"
});

export default function ReportsPage() {
  return <ReportsClient />;
}
