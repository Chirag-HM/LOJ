import storyData from "@/data/server-story.json";
import { StoryClockClient } from "@/components/story/StoryClockClient";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · 24-Hour Clock",
  description: "Interactive 24-hour event ring with UTC and local time toggle, including midnight-crossing events.",
  path: "/server-248/clock"
});

export default function StoryClockPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 04 / 06"
      heading={SERVER_STORY_COPY.detail.clockHeading}
      sub={SERVER_STORY_COPY.detail.clockSub}
      prev={{ label: "Rules", href: "/server-248/rules" }}
      next={{ label: "Milestones", href: "/server-248/milestones" }}
      related={[
        { label: "Event Guides", href: "/guides#events" },
        { label: "Event Points", href: "/points" },
        { label: "Growth Planner", href: "/planner" }
      ]}
    >
      <StoryClockClient events={storyData.events} />
    </StoryDetailShell>
  );
}
