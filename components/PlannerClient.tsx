"use client";

import { useEffect, useMemo, useState } from "react";
import { ForticladCalc } from "@/components/planner/ForticladCalc";
import {
  ArmorCalc,
  CollectionCalc,
  EquipmentCalc,
  FcLabCalc,
  HeroEquipCalc,
  HeroStarCalc,
  SatelliteCalc,
  TomeCalc,
  VipCalc
} from "@/components/planner/StandardCalcs";
import { ToolIconView } from "@/components/planner/ToolIcons";
import {
  ChecklistCalc,
  MyPlanView,
  ResourceGoalCalc,
  SpeedupsCalc,
  UpgradeCalc
} from "@/components/planner/UtilityCalcs";
import {
  TOOL_CATEGORIES,
  TOOL_REGISTRY,
  computeBestDay,
  getToolMeta
} from "@/lib/calculators/registry";
import type { BagStore, PlanItem, ToolId } from "@/lib/calculators/types";
import { KEYS, readJson, writeJson } from "@/lib/storage";
import type { ScheduleData } from "@/lib/types";

const TAB_ORDER: ToolId[] = [
  "home",
  "plan",
  "upg",
  "fort",
  "sat",
  "lab",
  "col",
  "hq",
  "hstar",
  "eqp",
  "tom",
  "arm",
  "vip",
  "spd",
  "res",
  "chk"
];

export function PlannerClient() {
  const [activeTool, setActiveTool] = useState<ToolId>("home");
  const [cat, setCat] = useState("all");
  const [search, setSearch] = useState("");
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [bagInv, setBagInv] = useState<Record<string, number>>({});
  const [cal, setCal] = useState<ScheduleData | null>(null);

  useEffect(() => {
    const savedPlan = readJson<PlanItem[]>(KEYS.PLAN, []);
    if (Array.isArray(savedPlan)) setPlan(savedPlan);

    const savedBag = readJson<BagStore | null>(KEYS.BAG, null);
    if (savedBag && savedBag.inv && typeof savedBag.inv === "object") {
      setBagInv(savedBag.inv);
    }

    const savedCal = readJson<ScheduleData | null>(KEYS.OFFICIAL_CAL, null);
    if (savedCal && savedCal.startDate && Array.isArray(savedCal.events)) {
      setCal(savedCal);
    }
  }, []);

  const updatePlan = (fn: (prev: PlanItem[]) => PlanItem[]) => {
    setPlan((prev) => {
      const next = fn(prev);
      writeJson(KEYS.PLAN, next);
      return next;
    });
  };

  const handleAddToPlan = (item: PlanItem) => {
    updatePlan((prev) => [...prev, item]);
  };

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TOOL_REGISTRY.filter((t) => {
      if (cat !== "all" && t.cat !== cat) return false;
      if (q && !`${t.title} ${t.desc} ${t.catLabel}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [cat, search]);

  const openTool = (id: ToolId) => {
    setActiveTool(id);
    if (typeof window !== "undefined") window.scrollTo(0, 0);
  };

  const activeMeta = activeTool !== "home" ? getToolMeta(activeTool) : undefined;
  const bestDay = activeTool !== "home" ? computeBestDay(activeTool, cal) : null;

  return (
    <main className="pl-wrap">
      <header className="pl-head">
        <h1>GROWTH PLANNER.</h1>
        {activeTool !== "home" && (
          <nav className="pl-tabs" role="tablist" aria-label="Growth Planner tools">
            {TAB_ORDER.map((id) => {
              const label =
                id === "home"
                  ? "All tools"
                  : id === "plan"
                    ? `My Plan${plan.length ? ` (${plan.length})` : ""}`
                    : getToolMeta(id)?.tabLabel || id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTool === id}
                  onClick={() => openTool(id)}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {activeTool === "home" && (
        <section>
          <div className="pl-toolbar">
            <div className="pl-chips" role="tablist" aria-label="Tool categories">
              {TOOL_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`pl-tchip ${cat === c.id ? "active" : ""}`}
                  onClick={() => setCat(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              placeholder="Search calculators…"
              aria-label="Search calculators"
              className="pl-search"
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="pl-tiles">
            {filteredTools.length ? (
              filteredTools.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="pl-tile"
                  style={{ ["--tc" as string]: t.color }}
                  onClick={() => openTool(t.id)}
                >
                  <div className="pl-tile-top">
                    <span className="pl-tile-ico">
                      <ToolIconView id={t.id} icon={t.icon} size={62} />
                    </span>
                    <span className="pl-tile-cat">{t.catLabel}</span>
                  </div>
                  <strong>{t.title}</strong>
                  <span className="pl-tdesc">{t.desc}</span>
                </button>
              ))
            ) : (
              <p className="pl-note" style={{ gridColumn: "1 / -1", textAlign: "center", padding: 24 }}>
                No matching tools found.
              </p>
            )}
          </div>
        </section>
      )}

      {activeMeta && activeTool === "fort" && (
        <ForticladCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "sat" && (
        <SatelliteCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "lab" && (
        <FcLabCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "col" && (
        <CollectionCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "hq" && (
        <HeroEquipCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "hstar" && (
        <HeroStarCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "eqp" && (
        <EquipmentCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "tom" && (
        <TomeCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "arm" && (
        <ArmorCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "vip" && (
        <VipCalc
          meta={activeMeta}
          bagInv={bagInv}
          bestDay={bestDay}
          onAddToPlan={handleAddToPlan}
        />
      )}
      {activeMeta && activeTool === "upg" && <UpgradeCalc meta={activeMeta} />}
      {activeMeta && activeTool === "spd" && <SpeedupsCalc meta={activeMeta} />}
      {activeMeta && activeTool === "res" && <ResourceGoalCalc meta={activeMeta} />}
      {activeMeta && activeTool === "chk" && <ChecklistCalc meta={activeMeta} />}
      {activeMeta && activeTool === "plan" && (
        <MyPlanView
          meta={activeMeta}
          plan={plan}
          onRemove={(idx) => updatePlan((prev) => prev.filter((_, i) => i !== idx))}
          onClear={() => updatePlan(() => [])}
        />
      )}

      <p className="pl-disclaimer">
        Unofficial fan tool. Not affiliated with Singapore Just Game Technology Pte. Ltd. Always
        check numbers against your game.
      </p>
    </main>
  );
}
