import heroesData from "@/data/heroes.json";
import type { Hero } from "@/lib/types";
import { HeroesClient } from "@/components/HeroesClient";

export default function HeroesPage() {
  return <HeroesClient heroes={heroesData.heroes as Hero[]} />;
}
