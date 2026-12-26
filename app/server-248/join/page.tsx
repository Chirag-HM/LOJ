import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · Join",
  description: "How to join and settle into Server 248.",
  path: "/server-248/join"
});

export default function StoryJoinPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 06 / 06"
      heading={SERVER_STORY_COPY.detail.joinHeading}
      sub={SERVER_STORY_COPY.detail.joinSub}
      prev={{ label: "Milestones", href: "/server-248/milestones" }}
      next={{ label: "Alliances", href: "/server-248/alliances" }}
      related={[
        { label: "Guides", href: "/guides" },
        { label: "Hero Teams", href: "/teams" },
        { label: "Growth Planner", href: "/planner" }
      ]}
    >
      <div className="st-grid">
        {storyData.joinSteps.map((s) => (
          <article key={s.step} className="st-card">
            <span className="st-kicker">STEP {s.step}</span>
            <h2>{s.title}</h2>
            <p className="st-prose">{s.body}</p>
          </article>
        ))}
      </div>
    </StoryDetailShell>
  );
}
