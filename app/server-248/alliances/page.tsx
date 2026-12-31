import Link from "next/link";
import { ACTIVE_ALLIANCES, GBK_MENTION } from "@/lib/alliances";
import { SERVER_STORY_COPY } from "@/content/copy";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Our story · Alliances",
  description: "Choose FAP, SIN, or KTM to view per-alliance event times and rules.",
  path: "/server-248/alliances"
});

export default function StoryAlliancesIndexPage() {
  return (
    <main className="ss2-al-wrap">
      <div className="ss2-al-top">
        <Link href="/server-248#orbit" className="ss2-pill-link">
          {SERVER_STORY_COPY.alliancePage.backToOrbit}
        </Link>
      </div>
      <header className="ss2-al-head">
        <h1>Server 248 Alliances</h1>
        <p className="ss2-note">Pick an alliance to view Cage, Crystal Clash, Sandsea, and Turmoil Surge timings.</p>
      </header>
      <div className="ss2-idx-grid">
        {ACTIVE_ALLIANCES.map((a) => (
          <Link
            key={a.slug}
            href={`/server-248/alliances/${a.slug}`}
            className="ss2-alliance-box"
            style={{ ["--ac" as string]: a.accent, textDecoration: "none" }}
          >
            <strong>{a.heading}</strong>
            <span>{a.tagline}</span>
          </Link>
        ))}
      </div>
      <p className="ss2-gbk" style={{ marginTop: 28 }}>{GBK_MENTION}</p>
    </main>
  );
}
