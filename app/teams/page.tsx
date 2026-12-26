import heroData from "@/data/heroes.json";
import { TeamsClient } from "@/components/TeamsClient";
import type { Hero } from "@/lib/types";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Hero Teams",
  description: "Recommended 1/2/3-march lineups for Gorilla, Cage, Solo, Rally Attack, and Rally Defense.",
  path: "/teams"
});

export default function TeamsPage() {
  const heroes = (heroData.heroes || []) as unknown as Hero[];
  return <TeamsClient heroes={heroes} />;
}
