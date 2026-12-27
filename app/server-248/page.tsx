import storyConfig from "@/data/server-story.json";
import { ACTIVE_ALLIANCES, GBK_MENTION } from "@/lib/alliances";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata } from "@/lib/seo";
import type { ServerStoryData } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Our story",
  description: "Scroll-driven story introducing Server 248, its three alliances (FAP, SIN, KTM), and per-alliance event schedules.",
  path: "/server-248"
});

const combinedData: ServerStoryData = {
  icons: storyConfig.icons,
  gbkMention: GBK_MENTION,
  alliances: ACTIVE_ALLIANCES
};

export default function ServerStoryPage() {
  return <StoryClient data={combinedData} />;
}
