import { PlannerClient } from "@/components/PlannerClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Growth Planner",
  description: "Upgrade cost calculators for Forticlad, Satellites, FC Lab, Tomes, Armor, Equipment, Hero Stars, VIP, and more.",
  path: "/planner"
});

export default function PlannerPage() {
  return <PlannerClient />;
}
