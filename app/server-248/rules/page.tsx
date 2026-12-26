import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · Rules",
  description: "Placeholder community rules and guidelines for Server 248.",
  path: "/server-248/rules"
});

export default function StoryRulesPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 03 / 06"
      heading={SERVER_STORY_COPY.detail.rulesHeading}
      sub={SERVER_STORY_COPY.detail.rulesSub}
      prev={{ label: "Events", href: "/server-248/events" }}
      next={{ label: "Clock", href: "/server-248/clock" }}
      related={[
        { label: "Guides", href: "/guides" },
        { label: "Server Hub", href: "/server-hub" }
      ]}
    >
      <div className="st-stack">
        {storyData.rules.map((r, i) => (
          <article key={r.id} className="st-card">
            <span className="st-kicker">RULE {String(i + 1).padStart(2, "0")}</span>
            <h2>{r.title}</h2>
            <p className="st-prose">{r.body}</p>
          </article>
        ))}
      </div>
    </StoryDetailShell>
  );
}
