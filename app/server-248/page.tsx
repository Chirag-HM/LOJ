import fs from "node:fs";
import path from "node:path";
import hubData from "@/data/server-hub.json";
import storyConfig from "@/data/server-story.json";
import { ACTIVE_ALLIANCES, GBK_MENTION } from "@/lib/alliances";
import { StoryClient } from "@/components/story/StoryClient";
import { buildPageMetadata } from "@/lib/seo";
import type { Frame10EyesAvailability } from "@/lib/story/calc";
import type { ServerStoryData, SvsLogEntry } from "@/lib/story/types";

export const metadata = buildPageMetadata({
  title: "Our story",
  description: "Scroll-driven cinematic story for Server 248: alliances (FAP, SIN, KTM), SvS war record, and command deck.",
  path: "/server-248"
});

const combinedData: ServerStoryData = {
  icons: storyConfig.icons,
  gbkMention: GBK_MENTION,
  alliances: ACTIVE_ALLIANCES,
  svsLog: hubData.sampleSvs as SvsLogEntry[]
};

export default function ServerStoryPage() {
  const frame10Eyes: Frame10EyesAvailability = {
    desktopExists: fs.existsSync(path.join(process.cwd(), "public", "story", "eyes.webp")),
    mobileExists: fs.existsSync(path.join(process.cwd(), "public", "story", "eyes-mobile.webp"))
  };
  return <StoryClient data={combinedData} frame10Eyes={frame10Eyes} />;
}
