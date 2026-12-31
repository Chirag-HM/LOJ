"use client";

import Image from "next/image";
import type { Hero } from "@/lib/types";

export function getMissingCoreFields(h: Hero): string[] {
  const missing: string[] = [];
  if (!h.name?.trim()) missing.push("name");
  if (!h.troopType?.trim()) missing.push("troop");
  if (!h.season?.trim()) missing.push("season");
  if (!h.skills?.war?.length) missing.push("war skills");
  return missing;
}

export function isHeroDataIncomplete(h: Hero): boolean {
  return getMissingCoreFields(h).length > 0;
}

interface HeroCardProps {
  hero: Hero;
  owned?: boolean;
  comparing?: boolean;
  onOpen: () => void;
  onToggleOwned: () => void;
}

export function HeroCard({ hero, owned = false, comparing = false, onOpen, onToggleOwned }: HeroCardProps) {
  const hasPassive = hero.skills?.war?.some((s) => /passive/i.test(s.tag || ""));
  const hasJoiner = hero.skills?.war?.some((s) => /joiner/i.test(s.tag || ""));
  const incomplete = isHeroDataIncomplete(hero);

  return (
    <div
      className={`hr-card ${owned ? "owned" : ""} ${comparing ? "comparing" : ""}`}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-label={`Open hero file for ${hero.name}`}
    >
      <button
        type="button"
        className="hr-star-btn"
        aria-label={owned ? `Remove ${hero.name} from My Heroes` : `Add ${hero.name} to My Heroes`}
        aria-pressed={owned}
        onClick={(e) => {
          e.stopPropagation();
          onToggleOwned();
        }}
      >
        {owned ? "★" : "☆"}
      </button>

      <div className="hr-img-wrap">
        {hero.image ? (
          <Image
            src={hero.image}
            alt={hero.name}
            width={256}
            height={256}
            loading="lazy"
            style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top center", display: "block" }}
          />
        ) : (
          <div className="hr-img-fallback" aria-hidden="true">
            {(hero.name || "?").slice(0, 1).toUpperCase()}
          </div>
        )}
      </div>

      <div className="hr-name">{hero.name}</div>
      <div className="hr-meta">
        {hero.season}
        {hero.tier ? ` · ${hero.tier}` : ""} · {hero.troopType || "Unknown"}
      </div>

      <div className="hr-tags">
        {hero.roles.map((r) => (
          <span key={r} className={`htag ${r === "Rally" ? "gold" : r === "Defense" ? "cyan" : ""}`}>
            {r}
          </span>
        ))}
        {hasPassive && <span className="htag ok">Passive</span>}
        {hasJoiner && <span className="htag gold">Joiner</span>}
        {incomplete && <span className="htag warn">Partial</span>}
      </div>
    </div>
  );
}
