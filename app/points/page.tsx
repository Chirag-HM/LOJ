import { PointsClient } from "@/components/PointsClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Event Points & Scores",
  description: "Estimate event scoring from your stocked items and track personal daily scores against alliance targets.",
  path: "/points"
});

export default function PointsPage() {
  return <PointsClient />;
}
