import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

const PUBLIC_ROUTES = [
  { path: "/", priority: 1.0, changeFrequency: "daily" as const },
  { path: "/heroes", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/teams", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/planner", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/points", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/guides", priority: 0.9, changeFrequency: "weekly" as const },
  { path: "/reports", priority: 0.8, changeFrequency: "daily" as const },
  { path: "/war-room", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/server-hub", priority: 0.8, changeFrequency: "weekly" as const },
  { path: "/server-248", priority: 0.85, changeFrequency: "weekly" as const },
  { path: "/server-248/alliances", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/server-248/events", priority: 0.7, changeFrequency: "weekly" as const },
  { path: "/server-248/rules", priority: 0.7, changeFrequency: "monthly" as const },
  { path: "/server-248/clock", priority: 0.75, changeFrequency: "daily" as const },
  { path: "/server-248/milestones", priority: 0.65, changeFrequency: "monthly" as const },
  { path: "/server-248/join", priority: 0.75, changeFrequency: "monthly" as const },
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
