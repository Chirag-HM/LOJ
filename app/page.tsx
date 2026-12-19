import schedule from "@/data/schedule.json";
import { TodayDashboard } from "@/components/TodayDashboard";

export default function TodayPage() {
  return <TodayDashboard defaultSchedule={schedule} />;
}
