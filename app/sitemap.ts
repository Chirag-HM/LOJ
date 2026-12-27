import type { MetadataRoute } from "next";
import { ACTIVE_ALLIANCES } from "@/lib/alliances";
import { SITE_URL } from "@/lib/seo";

// Static routes; active alliance pages (/server-248/alliances/<slug>) are derived from data/alliances.json
// Merged alliance GBK is intentionally excluded so it is never linked as a page.
const PUBLIC_ROUTES = [
  { path: "/", priority: 1.0, changeFrequency: "daily" as const },
  { path: "/heroes", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/teams", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/planner", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/points", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/guides", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/reports", priority: 0.8, changeFrequency: "daily" as const },
  { path: "/war-room", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/server-hub", priority: 0.8, changeFrequency: "weekly" as const }, // Server Hub
  { path: "/server-248", priority: 0.85, changeFrequency: "weekly" as const }, // Our story
  { path: "/server-248/alliances", priority: 0.75, changeFrequency: "weekly" as const },
  ...ACTIVE_ALLIANCES.map((a) => ({
    path: `/server-248/alliances/${a.slug}`,
    priority: 0.75,
    changeFrequency: "weekly" as const
  })),
  { path: "/bag-scan", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" as const }
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PUBLIC_ROUTES.map((r) => ({
    url: `${SITE_URL}${r.path}`,
    lastModified,
    changeFrequency: r.changeFrequency,
    priority: r.priority
  }));
}
