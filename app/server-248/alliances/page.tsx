import Link from "next/link";
import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · Alliances",
  description: "Placeholder alliance directory and play windows for Server 248.",
  path: "/server-248/alliances"
});

export default function StoryAlliancesPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 01 / 06"
      heading={SERVER_STORY_COPY.detail.alliancesHeading}
      sub={SERVER_STORY_COPY.detail.alliancesSub}
      prev={{ label: "Join", href: "/server-248/join" }}
      next={{ label: "Events", href: "/server-248/events" }}
      related={[
        { label: "Server Hub", href: "/server-hub" },
        { label: "Hero Teams", href: "/teams" }
      ]}
    >
      <div className="st-grid">
        {storyData.alliances.map((a) => (
          <Link key={a.tag} href={`/server-248/alliances/${a.tag.toLowerCase()}`} className="st-card st-card-link">
            <div className="st-row-between">
              <span className="st-tag">[{a.tag}]</span>
              <span className="st-cadence">{a.role}</span>
            </div>
            <h2>{a.name}</h2>
            <p className="st-note">{a.summary}</p>
            <div className="st-meta mono">{a.timezoneUtc} · {a.language}</div>
          </Link>
        ))}
      </div>
    </StoryDetailShell>
  );
}
