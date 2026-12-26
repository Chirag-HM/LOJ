import { notFound } from "next/navigation";
import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { buildPageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return storyData.events.map((ev) => ({ slug: ev.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ev = storyData.events.find((e) => e.slug === slug);
  return buildPageMetadata({
    title: ev ? ev.name : "Event",
    description: ev?.summary || "Server 248 event details.",
    path: `/server-248/events/${slug}`
  });
}

export default async function StoryEventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const idx = storyData.events.findIndex((e) => e.slug === slug);
  if (idx < 0) notFound();
  const ev = storyData.events[idx];
  const prev = storyData.events[(idx - 1 + storyData.events.length) % storyData.events.length];
  const next = storyData.events[(idx + 1) % storyData.events.length];

  return (
    <StoryDetailShell
      kicker={`EVENT · ${ev.cadence.toUpperCase()}`}
      heading={ev.name}
      sub={ev.summary}
      prev={{ label: prev.name, href: `/server-248/events/${prev.slug}` }}
      next={{ label: next.name, href: `/server-248/events/${next.slug}` }}
      related={[
        { label: "24-Hour Clock", href: "/server-248/clock" },
        { label: "Playbook Guide", href: ev.relatedGuide },
        { label: "Open Tool", href: ev.relatedTool }
      ]}
    >
      <div className="st-card">
        <div className="st-kv"><span>UTC Window</span><strong>{ev.startUtc} – {ev.endUtc} UTC</strong></div>
        <div className="st-kv"><span>Cadence</span><strong>{ev.cadence}</strong></div>
        <div className="st-kv"><span>Midnight Rollover</span><strong>{ev.endUtc < ev.startUtc ? "Yes" : "No"}</strong></div>
      </div>
      <div className="st-card">
        <h2>Preparation Checklist</h2>
        <p className="st-prose">{ev.prep}</p>
      </div>
    </StoryDetailShell>
  );
}
