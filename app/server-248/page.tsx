import resultsData from "@/data/server-results.json";
import storyConfig from "@/data/server-story.json";
import { ACTIVE_ALLIANCES, GBK_MENTION } from "@/lib/alliances";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata, OG_STORY_IMAGE_PATH } from "@/lib/seo";
import type { ServerResultEntry, ServerStoryData } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Our Story — You Are Not Alone",
  description: "Three alliances (FAP, SIN, KTM). One server when SvS begins. Scroll through Server 248's cinematic story and campaign record.",
  path: "/server-248",
  image: OG_STORY_IMAGE_PATH,
  imageAlt: "Server 248 — You Are Not Alone. Three alliances, one server."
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
