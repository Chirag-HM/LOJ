import heroesData from "@/data/heroes.json";
import type { Hero } from "@/lib/types";
import { HeroesClient } from "@/components/HeroesClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Heroes",
  description: "Browse all Server 248 heroes by season, role, and troop type, track owned stars, and compare skills.",
  path: "/heroes"
});

export default function HeroesPage() {
  return <HeroesClient heroes={heroesData.heroes as Hero[]} />;
}
