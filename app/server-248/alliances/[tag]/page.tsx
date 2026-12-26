import { notFound } from "next/navigation";
import storyData from "@/data/server-story.json";
import { AllianceOrbitClient } from "@/components/story/AllianceOrbitClient";
import { buildPageMetadata } from "@/lib/seo";
import type { StoryAllianceItem } from "@/lib/story/types";

export function generateStaticParams() {
  return storyData.alliances.map((a) => ({ tag: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ tag: string }> }) {
  const { tag } = await params;
  const alliance = storyData.alliances.find((a) => a.slug === tag.toLowerCase());
  return buildPageMetadata({
    title: alliance ? alliance.heading : "Alliance",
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
  const alliance = storyData.alliances.find((a) => a.slug === tag.toLowerCase()) as
    | StoryAllianceItem
    | undefined;
  if (!alliance) notFound();
  return <AllianceOrbitClient alliance={alliance} />;
}
