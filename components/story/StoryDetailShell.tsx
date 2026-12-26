import Link from "next/link";
import type { ReactNode } from "react";
import { SERVER_STORY_COPY } from "@/content/copy";

interface NavLink {
  label: string;
  href: string;
}

interface StoryDetailShellProps {
  kicker: string;
  heading: string;
  sub: string;
  prev?: NavLink;
  next?: NavLink;
  related?: NavLink[];
  children: ReactNode;
}

export function StoryDetailShell({
  kicker,
  heading,
  sub,
  prev,
  next,
  related,
  children
}: StoryDetailShellProps) {
  return (
    <main className="st-detail-wrap">
      <div className="st-detail-top">
        <Link href="/server-248#orbit" className="st-pill-link">
          {SERVER_STORY_COPY.detail.backToOrbit}
        </Link>
        <span className="st-kicker">{kicker}</span>
      </div>

      <header className="st-detail-head">
        <h1>{heading}</h1>
        <p className="st-lead">{sub}</p>
      </header>

      <div className="st-detail-body">{children}</div>

      {related && related.length > 0 && (
        <section className="st-card" aria-label={SERVER_STORY_COPY.detail.relatedLinksHeading}>
          <h2>{SERVER_STORY_COPY.detail.relatedLinksHeading}</h2>
          <div className="st-link-row">
            {related.map((r) => (
              <Link key={r.href} href={r.href} className="st-pill-link">
                {r.label} →
              </Link>
            ))}
          </div>
        </section>
      )}

      <nav className="st-pn-nav" aria-label="Story page navigation">
        {prev ? (
          <Link href={prev.href} className="st-pn-link">
            <small>{SERVER_STORY_COPY.detail.prevLabel}</small>
            <strong>{prev.label}</strong>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={next.href} className="st-pn-link right">
            <small>{SERVER_STORY_COPY.detail.nextLabel}</small>
            <strong>{next.label}</strong>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
}
