import heroData from "@/data/heroes.json";
import { TeamsClient } from "@/components/TeamsClient";
import type { Hero } from "@/lib/types";

export default function TeamsPage() {
  const heroes = (heroData.heroes || []) as unknown as Hero[];
  return <TeamsClient heroes={heroes} />;
}
