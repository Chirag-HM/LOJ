import { notFound } from "next/navigation";
import storyData from "@/data/server-story.json";
import { StoryDetailShell } from "@/components/story/StoryDetailShell";
import { buildPageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return storyData.alliances.map((a) => ({ tag: a.tag.toLowerCase() }));
}

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const alliance = storyData.alliances.find((a) => a.tag.toLowerCase() === tag.toLowerCase());
  return buildPageMetadata({
    title: alliance ? `[${alliance.tag}] ${alliance.name}` : "Alliance",
    description: alliance?.summary || "Server 248 alliance details.",
    path: `/server-248/alliances/${tag.toLowerCase()}`
  });
}

export default async function StoryAllianceDetailPage({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const idx = storyData.alliances.findIndex((a) => a.tag.toLowerCase() === tag.toLowerCase());
  if (idx < 0) notFound();
  const a = storyData.alliances[idx];
  const prev = storyData.alliances[(idx - 1 + storyData.alliances.length) % storyData.alliances.length];
  const next = storyData.alliances[(idx + 1) % storyData.alliances.length];

  return (
    <StoryDetailShell
      kicker={`ALLIANCE · [${a.tag}]`}
      heading={a.name}
      sub={a.summary}
      prev={{ label: `[${prev.tag}] ${prev.name}`, href: `/server-248/alliances/${prev.tag.toLowerCase()}` }}
      next={{ label: `[${next.tag}] ${next.name}`, href: `/server-248/alliances/${next.tag.toLowerCase()}` }}
      related={[
        { label: "All Alliances", href: "/server-248/alliances" },
        { label: "Guides", href: "/guides" },
        { label: "Hero Teams", href: "/teams" }
      ]}
    >
      <div className="st-card">
        <div className="st-kv"><span>Tag</span><strong>[{a.tag}]</strong></div>
        <div className="st-kv"><span>Active Window</span><strong>{a.timezoneUtc}</strong></div>
        <div className="st-kv"><span>Role</span><strong>{a.role}</strong></div>
        <div className="st-kv"><span>Language</span><strong>{a.language}</strong></div>
        <div className="st-kv"><span>Contact</span><strong>{a.contact}</strong></div>
      </div>
      <div className="st-card">
        <h2>Focus Areas</h2>
        <div className="st-link-row">
          {a.focus.map((f) => (
            <span key={f} className="st-tag">{f}</span>
          ))}
        </div>
      </div>
    </StoryDetailShell>
  );
}
