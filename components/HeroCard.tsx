"use client";

import type { Hero } from "@/lib/types";

interface HeroCardProps {
  hero: Hero;
  owned?: boolean;
  onClick?: () => void;
  subtitle?: string;
}

export function HeroCard({ hero, owned = false, onClick, subtitle }: HeroCardProps) {
  return (
    <button type="button" className="hcard" onClick={onClick} title={`Open ${hero.name}`}>
      <div className="hcard-pic">
        <img src={hero.image} alt={hero.name} loading="lazy" />
        <span className="hcard-sn">{hero.season}</span>
        {owned && <span className="hcard-own">OWN</span>}
      </div>
      <span className="hcard-name">{hero.name}</span>
      <span className="hcard-sub">{subtitle || hero.troopType}</span>
    </button>
  );
}
