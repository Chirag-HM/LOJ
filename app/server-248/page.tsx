import storyData from "@/data/server-story.json";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata } from "@/lib/seo";
import type { ServerStoryData } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Server 248 Story",
  description: "Animated chronicle, orbit directory, five story chapters, and live 24-hour event ring for Server 248.",
  path: "/server-248"
});

export default function ServerStoryPage() {
  return <StoryClient data={storyData as ServerStoryData} />;
}
