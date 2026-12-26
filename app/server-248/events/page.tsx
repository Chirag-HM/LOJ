import Link from "next/link";
import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Story · Events",
  description: "Placeholder rotating event schedule for Server 248.",
  path: "/server-248/events"
});

export default function StoryEventsPage() {
  return (
    <StoryDetailShell
      kicker="ORBIT 02 / 06"
      heading={SERVER_STORY_COPY.detail.eventsHeading}
      sub={SERVER_STORY_COPY.detail.eventsSub}
      prev={{ label: "Alliances", href: "/server-248/alliances" }}
      next={{ label: "Rules", href: "/server-248/rules" }}
      related={[
        { label: "24-Hour Clock", href: "/server-248/clock" },
        { label: "Guides", href: "/guides" },
        { label: "Growth Planner", href: "/planner" }
      ]}
    >
      <div className="st-grid">
        {storyData.events.map((ev) => (
          <Link key={ev.slug} href={`/server-248/events/${ev.slug}`} className="st-card st-card-link">
            <div className="st-row-between">
              <span className="st-dot" style={{ background: ev.color }} aria-hidden="true" />
              <span className="st-cadence">{ev.cadence}</span>
            </div>
            <h2>{ev.name}</h2>
            <p className="st-note">{ev.summary}</p>
            <div className="st-meta mono">
              {ev.startUtc}–{ev.endUtc} UTC{ev.endUtc < ev.startUtc ? " (crosses midnight)" : ""}
            </div>
          </Link>
        ))}
      </div>
    </StoryDetailShell>
  );
}
