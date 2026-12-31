import { notFound } from "next/navigation";
import { ACTIVE_ALLIANCES, getActiveAllianceBySlug } from "@/lib/alliances";
import { AllianceOrbitClient } from "@/components/story/AllianceOrbitClient";
import { buildPageMetadata } from "@/lib/seo";

export function generateStaticParams() {
  return ACTIVE_ALLIANCES.map((a) => ({ tag: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const alliance = getActiveAllianceBySlug(tag);
  return buildPageMetadata({
    title: alliance ? `${alliance.heading} · Our story` : "Alliance · Our story",
    description: alliance ? `${alliance.heading} event times and rules.` : "Server 248 alliance events.",
    path: `/server-248/alliances/${tag.toLowerCase()}`
  });
}

export default async function AllianceStoryPage({
  params
}: {
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  const alliance = getActiveAllianceBySlug(tag);
  if (!alliance) notFound();
  return <AllianceOrbitClient alliance={alliance} />;
}
