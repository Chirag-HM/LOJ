import resultsData from "@/data/server-results.json";
import storyConfig from "@/data/server-story.json";
import { ACTIVE_ALLIANCES, GBK_MENTION } from "@/lib/alliances";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata } from "@/lib/seo";
import type { ServerResultEntry, ServerStoryData } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Our story",
  description: "Scroll-driven cinematic story for Server 248: alliances (FAP, SIN, KTM), SvS war record, and command deck.",
  path: "/server-248"
});

const combinedData: ServerStoryData = {
  icons: storyConfig.icons,
  gbkMention: GBK_MENTION,
  alliances: ACTIVE_ALLIANCES,
  results: resultsData.results as ServerResultEntry[]
};

export default function ServerStoryPage() {
  return <StoryClient data={combinedData} />;
}
