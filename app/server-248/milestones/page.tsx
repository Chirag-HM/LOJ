import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · Milestones",
  description: "Placeholder milestone timeline for Server 248.",
  path: "/server-248/milestones"
});

export default function StoryMilestonesPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 05 / 06"
      heading={SERVER_STORY_COPY.detail.milestonesHeading}
      sub={SERVER_STORY_COPY.detail.milestonesSub}
      prev={{ label: "Clock", href: "/server-248/clock" }}
      next={{ label: "Join", href: "/server-248/join" }}
      related={[
        { label: "Reports", href: "/reports" },
        { label: "War Room", href: "/war-room" }
      ]}
    >
      <div className="st-timeline">
        {storyData.milestones.map((m) => (
          <article key={m.label} className="st-card st-tl-item">
            <div className="st-row-between">
              <span className="st-tag">{m.label}</span>
              <span className="st-meta mono">{m.date}</span>
            </div>
            <h2>{m.title}</h2>
            <p className="st-prose">{m.note}</p>
          </article>
        ))}
      </div>
    </StoryDetailShell>
  );
}
