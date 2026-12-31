import { GuidesClient } from "@/components/GuidesClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Guides & Playbooks",
  description: "Event playbooks plus F2P, Average Spender, and Whale roadmaps with UTC-to-local time conversion.",
  path: "/guides"
});

export default function GuidesPage() {
  return <GuidesClient />;
}
