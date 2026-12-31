import schedule from "@/data/schedule.json";
import { TodayDashboard } from "@/components/TodayDashboard";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Today",
  description: "Daily Server 248 command dashboard, active event schedule, and quick tool links.",
  path: "/"
});

export default function TodayPage() {
  return <TodayDashboard defaultSchedule={schedule} />;
}
