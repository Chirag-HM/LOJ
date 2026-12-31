"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { useState } from "react";
import type { TeamModeKey } from "@/content/copy";
import type { Hero } from "@/lib/types";

type TroopType = "Shield" | "Bomber" | "Shooter";
const TROOPS: TroopType[] = ["Shield", "Bomber", "Shooter"];

export interface RecommendedModeOverride {
  rank: Record<TroopType, string[]>;
  ratio: Record<TroopType, number>;
  cageJoiners?: string[];
}

export type TeamsAdminOverrides = Partial<Record<TeamModeKey, RecommendedModeOverride>>;

interface RecommendedEditorModalProps {
  mode: TeamModeKey;
  modeName: string;
  heroes: Hero[];
  initial: RecommendedModeOverride;
  isOverridden: boolean;
  onSave: (next: RecommendedModeOverride) => void;
  onResetMode: () => void;
  onClose: () => void;
}

export function RecommendedEditorModal({
  mode,
  modeName,
  heroes,
  initial,
  isOverridden,
  onSave,
  onResetMode,
  onClose
}: RecommendedEditorModalProps) {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<TroopType | "ratio">(TROOPS[0]);
  const [rank, setRank] = useState<Record<TroopType, string[]>>({
    Shield: [...(initial.rank.Shield || [])],
    Bomber: [...(initial.rank.Bomber || [])],
    Shooter: [...(initial.rank.Shooter || [])]
  });
  const [ratio, setRatio] = useState<Record<TroopType, number>>({ ...initial.ratio });
  const [joiners, setJoiners] = useState<string[]>([...(initial.cageJoiners || [])]);

  const heroMap = new Map(heroes.map((h) => [h.id, h]));

  const moveItem = (list: string[], idx: number, to: number): string[] => {
    if (to < 0 || to >= list.length || idx === to) return list;
    const copy = [...list];
    const [item] = copy.splice(idx, 1);
    copy.splice(to, 0, item);
    return copy;
  };

  const renderRankList = (troop: TroopType) => {
    const list = rank[troop];
    const inList = new Set(list);
    const available = heroes
      .filter((h) => h.troopType === troop && !inList.has(h.id))
      .sort((a, b) => a.name.localeCompare(b.name));

    return (
      <div className="tm-rec-list-wrap">
        <p className="hr-ed-note" style={{ margin: 0 }}>
          Drag order using buttons: top 3 {troop} heroes fill <strong>March 1, 2 &amp; 3</strong> automatically.
        </p>

        <div className="tm-rec-list">
          {list.map((id, idx) => {
            const h = heroMap.get(id);
            return (
              <div key={id} className="tm-rec-row">
                <span className="tm-rec-pos">#{idx + 1}</span>
                {h?.image ? (
                  <Image
                    src={h.image}
                    alt=""
                    width={36}
                    height={36}
                    loading="lazy"
                    className="tm-rec-thumb"
                  />
                ) : (
                  <span className="tm-rec-thumb tm-rec-fb">{(h?.name || id).slice(0, 1).toUpperCase()}</span>
                )}
                <div className="tm-rec-info">
                  <strong>{h?.name || id}</strong>
                  <small>
                    {h ? `${h.season} · ${h.troopType}` : "Missing hero"}
                    {idx < 3 ? ` · March ${idx + 1}` : ""}
                  </small>
                </div>
                <div className="tm-rec-acts">
                  <button
                    type="button"
                    className="gcal-act-btn"
                    disabled={idx === 0}
                    title="Move to #1"
                    aria-label={`Move ${h?.name || id} to #1`}
                    onClick={() => setRank((prev) => ({ ...prev, [troop]: moveItem(prev[troop], idx, 0) }))}
                  >
                    ⤒
                  </button>
                  <button
                    type="button"
                    className="gcal-act-btn"
                    disabled={idx === 0}
                    title="Move up"
                    aria-label={`Move ${h?.name || id} up`}
                    onClick={() => setRank((prev) => ({ ...prev, [troop]: moveItem(prev[troop], idx, idx - 1) }))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="gcal-act-btn"
                    disabled={idx === list.length - 1}
                    title="Move down"
                    aria-label={`Move ${h?.name || id} down`}
                    onClick={() => setRank((prev) => ({ ...prev, [troop]: moveItem(prev[troop], idx, idx + 1) }))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="gcal-act-btn is-del"
                    title="Remove from ranking"
                    aria-label={`Remove ${h?.name || id}`}
                    onClick={() =>
                      setRank((prev) => ({ ...prev, [troop]: prev[troop].filter((x) => x !== id) }))
                    }
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {available.length > 0 && (
          <div className="tm-rec-add">
            <label htmlFor={`rec-add-${troop}`}>Add {troop} Hero</label>
            <select
              id={`rec-add-${troop}`}
              defaultValue=""
              onChange={(e) => {
                const pick = e.target.value;
                if (!pick) return;
                setRank((prev) => ({ ...prev, [troop]: [...prev[troop], pick] }));
                e.target.value = "";
              }}
            >
              <option value="">+ Select hero to add…</option>
              {available.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.season})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.div
      className="pmodal"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit recommended ${modeName} heroes`}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="hf-box hr-ed-box"
        initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 340, damping: 28 }}
      >
        <div className="hf-sticky-top">
          <div>
            <span className="hf-kicker" style={{ margin: 0 }}>
              ADMIN · RECOMMENDED META
            </span>
            <h2 className="hf-name" style={{ fontSize: "clamp(1.5rem, 4vw, 2rem)" }}>
              Edit {modeName}
            </h2>
          </div>
          <button type="button" className="hf-close" aria-label="Close editor" onClick={onClose}>
            ×
          </button>
        </div>

        <p className="hr-ed-note">
          Saving publishes these <strong>Recommended Combinations</strong> directly to the shared database so <strong>all players across every device</strong> see the updated lineup on refresh.
        </p>

        <div className="hr-ed-tabs" role="tablist" aria-label="Recommended editor sections">
          {TROOPS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={`hr-sp ${tab === t ? "active" : ""}`}
              onClick={() => setTab(t)}
            >
              {t} ({rank[t].length})
            </button>
          ))}
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ratio"}
            className={`hr-sp ${tab === "ratio" ? "active" : ""}`}
            onClick={() => setTab("ratio")}
          >
            Ratio{mode === "cage" ? " & Joiners" : ""}
          </button>
        </div>

        {tab !== "ratio" ? (
          renderRankList(tab)
        ) : (
          <div className="hr-ed-form">
            <div className="hr-ed-sub">Recommended Troop Ratio ({modeName})</div>
            <div className="tm-custom-ratios">
              {TROOPS.map((t) => (
                <label key={t} className="tm-cr-row">
                  <span className={`tm-slot-type ${t}`}>{t}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ratio[t]}
                    onChange={(e) => setRatio((prev) => ({ ...prev, [t]: Number(e.target.value) }))}
                  />
                  <b>{ratio[t]}%</b>
                </label>
              ))}
            </div>

            {mode === "cage" && (
              <div style={{ marginTop: 12 }}>
                <div className="hr-ed-sub" style={{ marginBottom: 8 }}>
                  Cage Top Joiners
                </div>
                <div className="tm-rec-list">
                  {joiners.map((id, idx) => {
                    const h = heroMap.get(id);
                    return (
                      <div key={id} className="tm-rec-row">
                        <span className="tm-rec-pos">#{idx + 1}</span>
                        <div className="tm-rec-info">
                          <strong>{h?.name || id}</strong>
                          <small>{h ? `${h.season} · ${h.troopType}` : "Missing hero"}</small>
                        </div>
                        <div className="tm-rec-acts">
                          <button
                            type="button"
                            className="gcal-act-btn"
                            disabled={idx === 0}
                            onClick={() => setJoiners((prev) => moveItem(prev, idx, idx - 1))}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn"
                            disabled={idx === joiners.length - 1}
                            onClick={() => setJoiners((prev) => moveItem(prev, idx, idx + 1))}
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="gcal-act-btn is-del"
                            onClick={() => setJoiners((prev) => prev.filter((x) => x !== id))}
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="tm-rec-add" style={{ marginTop: 8 }}>
                  <label htmlFor="cage-join-add">Add Joiner</label>
                  <select
                    id="cage-join-add"
                    defaultValue=""
                    onChange={(e) => {
                      const pick = e.target.value;
                      if (!pick || joiners.includes(pick)) return;
                      setJoiners((prev) => [...prev, pick]);
                      e.target.value = "";
                    }}
                  >
                    <option value="">+ Select hero…</option>
                    {heroes
                      .filter((h) => !joiners.includes(h.id))
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name} ({h.season} · {h.troopType})
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="hr-ed-foot">
          <button
            type="button"
            className="cta gold"
            onClick={() => onSave({ rank, ratio, ...(mode === "cage" ? { cageJoiners: joiners } : {}) })}
          >
            Save Recommended
          </button>
          {isOverridden && (
            <button type="button" className="hr-act-btn" onClick={onResetMode}>
              Restore Mode Default
            </button>
          )}
          <button type="button" className="hr-act-btn" style={{ marginLeft: "auto" }} onClick={onClose}>
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
