import storyData from "@/data/server-story.json";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata } from "@/lib/seo";
import type { ServerStoryData } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Server 248 Story",
  description: "Scroll-driven story introducing Server 248, its three alliances (FAP, SIN, KTM), and per-alliance event schedules.",
  path: "/server-248"
});

export default function ServerStoryPage() {
  return <StoryClient data={storyData as ServerStoryData} />;
}
