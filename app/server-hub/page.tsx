import { ServerHubClient } from "@/components/ServerHubClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Server Hub",
  description: "Server 248 alliance wheel, recurring schedule, matchup log, recruiting drafts, and town layout grid.",
  path: "/server-hub"
});

export default function ServerHubPage() {
  return <ServerHubClient />;
}
