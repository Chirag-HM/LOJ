"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { CalculatorShell } from "@/components/planner/CalculatorShell";
import { FortBuildingIcon } from "@/components/planner/ToolIcons";
import { fmtC, fmtN } from "@/lib/calculators/format";
import {
  FORT_BUILDINGS,
  calcFortTotal,
  defaultFortBuildings,
  fcCostFor,
  fcStageTotal
} from "@/lib/calculators/forticlad";
import { getBagAmount } from "@/lib/calculators/registry";
import type { BestDayResult, FortBuildingState, FortStore, PlanItem, ToolMeta } from "@/lib/calculators/types";
import { KEYS, readJson, writeJson } from "@/lib/storage";

const lvLabel = (l: number) => (l ? `FC ${l}` : "LV30");

export function ForticladCalc({
  meta,
  bagInv,
  bestDay,
  onAddToPlan
}: {
  meta: ToolMeta;
  bagInv: Record<string, number>;
  bestDay: BestDayResult | null;
  onAddToPlan: (item: PlanItem) => void;
}) {
  const [buildings, setBuildings] = useState<FortBuildingState[]>(() => defaultFortBuildings());
  const [own, setOwn] = useState<{ f: number; a: number }>({ f: 0, a: 0 });
  const [activeIdx, setActiveIdx] = useState(0);
  const [bagPrefilled, setBagPrefilled] = useState(false);

  useEffect(() => {
    const saved = readJson<FortStore | null>(KEYS.FORTICLAD, null);
    const bagF = getBagAmount(bagInv, "Forticlad Cores");
    const bagA = getBagAmount(bagInv, "Advanced Cores");

    if (saved && Array.isArray(saved.b) && saved.b.length === FORT_BUILDINGS.length) {
      setBuildings(
        saved.b.map((x, i) => {
          const mx = FORT_BUILDINGS[i].maxLevel;
          const cur = Math.max(0, Math.min(mx - 1, Number(x.cur) || 0));
          const tgt = Math.max(cur + 1, Math.min(mx, Number(x.tgt) || mx));
          return {
            on: x.on !== false,
            cur,
            step: Math.max(0, Math.min(4, Number(x.step) || 0)),
            tgt
          };
        })
      );
      const savedF = Math.max(0, Number(saved.own?.f) || 0);
      const savedA = Math.max(0, Number(saved.own?.a) || 0);
      const nextF = savedF || bagF;
      const nextA = savedA || bagA;
      setOwn({ f: nextF, a: nextA });
      if ((!savedF && bagF > 0) || (!savedA && bagA > 0)) setBagPrefilled(true);
    } else if (bagF > 0 || bagA > 0) {
      setOwn({ f: bagF, a: bagA });
      setBagPrefilled(true);
    }
  }, [bagInv]);

  const persist = (nextB: FortBuildingState[], nextOwn: { f: number; a: number }) => {
    writeJson(KEYS.FORTICLAD, { b: nextB, own: nextOwn });
  };

  const updateBuildings = (fn: (prev: FortBuildingState[]) => FortBuildingState[]) => {
    setBuildings((prev) => {
      const next = fn(prev);
      persist(next, own);
      return next;
    });
  };

  const updateOwn = (nextOwn: { f: number; a: number }) => {
    setOwn(nextOwn);
    persist(buildings, nextOwn);
  };

  const totals = calcFortTotal(buildings);
  const needF = Math.max(0, totals.fc - own.f);
  const needA = Math.max(0, totals.ad - own.a);
  const officeTgt = buildings[0]?.on ? buildings[0].tgt : 0;

  const activeB = FORT_BUILDINGS[activeIdx];
  const activeSt = buildings[activeIdx];
  const activeCost = fcCostFor(activeIdx, activeSt);

  const planItem: PlanItem | null =
    totals.count > 0
      ? {
          title: `Forticlad (${totals.count} bldg, ${totals.steps} steps)`,
          items: (
            [
              ["Forticlad Cores", totals.fc],
              ["Advanced Cores", totals.ad]
            ] as [string, number][]
          ).filter((x) => x[1] > 0)
        }
      : null;

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Tap any building card to set its own independent level (LV30–FC10) and step progress, or use the master goal bar below. Data from ecyu's Forticlad Upgrade chart and SgtCharles's Core Requirements guide."
      planItem={planItem}
      onAddToPlan={onAddToPlan}
      bestDay={bestDay}
      bagPrefilled={bagPrefilled}
      extra={
        <div className="pl-card">
          <h2>Totals per level</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Upgrade</th>
                  <th>Forticlad Cores</th>
                  <th>Advanced Cores</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 10 }, (_, idx) => {
                  const st = idx + 1;
                  const row = fcStageTotal(st);
                  return (
                    <tr key={st}>
                      <td>{st === 1 ? "Level 30 to FC 1" : `FC ${st - 1} to FC ${st}`}</td>
                      <td>{fmtN(row.fc)}</td>
                      <td>{row.ad ? fmtN(row.ad) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="pl-note" style={{ marginBottom: 0 }}>
            Each FC level takes 5 upgrade steps. Totals cover all 7 buildings, except FC 9 and FC 10, where
            the guide has no Medical Station costs. Advanced Cores start at FC 6.
          </p>
        </div>
      }
    >
      <div className="pl-fc-cores">
        <div className="pl-fc-core-card">
          <span className="pl-fc-core-img">
            <Image src="/assets/icons/core-normal.jpg" alt="Forticlad Core" width={64} height={64} />
          </span>
          <div className="pl-fc-core-meta">
            <div className="pl-fc-core-title">Forticlad Core</div>
            <div className="pl-fc-core-need">{fmtN(totals.fc)}</div>
            <label className="pl-fc-core-own">
              <span>Owned</span>
              <input
                type="number"
                min={0}
                value={own.f}
                onChange={(e) => updateOwn({ ...own, f: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <div
              className={`pl-fc-core-sub ${own.f && totals.count ? (needF ? "bad" : "ok") : ""}`}
            >
              {!totals.count
                ? "Select at least one building"
                : own.f
                  ? !needF
                    ? "✓ Enough owned"
                    : `Missing ${fmtN(needF)}`
                  : "Total needed for plan"}
            </div>
          </div>
        </div>

        <div className="pl-fc-core-card adv">
          <span className="pl-fc-core-img">
            <Image
              src="/assets/icons/core-adv.jpg"
              alt="Advanced Forticlad Core"
              width={64}
              height={64}
            />
          </span>
          <div className="pl-fc-core-meta">
            <div className="pl-fc-core-title">Advanced Forticlad Core</div>
            <div className="pl-fc-core-need">{fmtN(totals.ad)}</div>
            <label className="pl-fc-core-own">
              <span>Owned</span>
              <input
                type="number"
                min={0}
                value={own.a}
                onChange={(e) => updateOwn({ ...own, a: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <div
              className={`pl-fc-core-sub ${
                own.a && totals.ad && totals.count ? (needA ? "bad" : "ok") : ""
              }`}
            >
              {!totals.count
                ? "Select at least one building"
                : !totals.ad
                  ? "Starts at FC 6"
                  : own.a
                    ? !needA
                      ? "✓ Enough owned"
                      : `Missing ${fmtN(needA)}`
                    : "Required from FC 6+"}
            </div>
          </div>
        </div>
      </div>

      <div className="pl-fc-bar">
        <span className="pl-fc-lbl">Your buildings · tap card to edit level</span>
        <div className="pl-fc-quick">
          <button
            type="button"
            onClick={() => {
              updateBuildings((prev) => prev.map((st, i) => ({ ...st, on: i >= 1 && i <= 3 })));
              if (!(activeIdx >= 1 && activeIdx <= 3)) setActiveIdx(1);
            }}
          >
            3 Barracks
          </button>
          <button
            type="button"
            onClick={() => updateBuildings((prev) => prev.map((st) => ({ ...st, on: true })))}
          >
            All 7
          </button>
          <button
            type="button"
            onClick={() => {
              updateBuildings((prev) => prev.map((st, i) => ({ ...st, on: i === 0 })));
              setActiveIdx(0);
            }}
          >
            Office Only
          </button>
          <button
            type="button"
            onClick={() => {
              const reset = defaultFortBuildings();
              setBuildings(reset);
              setOwn({ f: 0, a: 0 });
              setActiveIdx(0);
              persist(reset, { f: 0, a: 0 });
            }}
          >
            Reset Levels
          </button>
        </div>
      </div>

      <div className="pl-fc-bgrid">
        {FORT_BUILDINGS.map((b, i) => {
          const st = buildings[i];
          const cost = fcCostFor(i, st);
          return (
            <button
              key={b.id}
              type="button"
              className={`pl-fc-bcard ${st.on ? "on" : "off"} ${i === activeIdx ? "active" : ""}`}
              onClick={() => setActiveIdx(i)}
            >
              <span className="pl-fc-bchk">{st.on ? "✓" : "—"}</span>
              <span className="pl-fc-bico">
                <FortBuildingIcon id={b.id} icon={b.icon} name={b.name} />
              </span>
              <span className="pl-fc-bname">{b.short}</span>
              <span className="pl-fc-blv">{lvLabel(st.cur)}</span>
              <span className="pl-fc-btgt">{st.on ? `→ FC${st.tgt}` : "EXCLUDED"}</span>
              <span className="pl-fc-bpips">
                {Array.from({ length: 5 }, (_, k) => (
                  <i key={k} className={k < st.step ? "done" : ""} />
                ))}
              </span>
              <span className="pl-fc-bcost">
                {st.on ? `${fmtC(cost.fc)}${cost.ad ? ` +${fmtC(cost.ad)}` : ""}` : "—"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="pl-fc-editor">
        <div className="pl-fc-ed-head">
          <div className="pl-fc-ed-title">
            <span className="pl-fc-ed-ico">
              <FortBuildingIcon id={activeB.id} icon={activeB.icon} name={activeB.name} />
            </span>
            <div>
              <strong>{activeB.name}</strong>
              <span>
                {activeSt.on ? `${lvLabel(activeSt.cur)} → FC${activeSt.tgt}` : "Excluded from plan"}
              </span>
            </div>
          </div>
          <div className="pl-fc-ed-cost">
            {activeSt.on ? (
              <>
                {fmtN(activeCost.fc)} FC
                {activeCost.ad ? <span className="adv"> +{fmtN(activeCost.ad)} AFC</span> : null} ·{" "}
                {activeCost.steps} steps
              </>
            ) : (
              "Tap a target FC below to include"
            )}
          </div>
        </div>

        <div className="pl-fc-ed-lbl">Current level</div>
        <div className="pl-fc-pills">
          {Array.from({ length: activeB.maxLevel }, (_, l) => (
            <button
              key={l}
              type="button"
              className={`pl-fc-pill ${activeSt.cur === l ? "sel" : ""}`}
              onClick={() =>
                updateBuildings((prev) =>
                  prev.map((st, idx) =>
                    idx === activeIdx
                      ? {
                          ...st,
                          cur: l,
                          tgt: st.tgt <= l ? Math.min(activeB.maxLevel, l + 1) : st.tgt
                        }
                      : st
                  )
                )
              }
            >
              {lvLabel(l)}
            </button>
          ))}
        </div>

        <div className="pl-fc-ed-lbl">Steps done toward next FC</div>
        <div className="pl-fc-pills">
          {[0, 1, 2, 3, 4].map((k) => (
            <button
              key={k}
              type="button"
              className={`pl-fc-pill ${activeSt.step === k ? "sel" : ""}`}
              onClick={() =>
                updateBuildings((prev) =>
                  prev.map((st, idx) => (idx === activeIdx ? { ...st, step: k } : st))
                )
              }
            >
              {k}/5
            </button>
          ))}
        </div>

        <div className="pl-fc-ed-lbl">Target level</div>
        <div className="pl-fc-pills">
          <button
            type="button"
            className={`pl-fc-pill off-btn ${!activeSt.on ? "sel" : ""}`}
            onClick={() =>
              updateBuildings((prev) =>
                prev.map((st, idx) => (idx === activeIdx ? { ...st, on: false } : st))
              )
            }
          >
            OFF
          </button>
          {Array.from({ length: activeB.maxLevel }, (_, idx) => {
            const l = idx + 1;
            const disabled = l <= activeSt.cur;
            return (
              <button
                key={l}
                type="button"
                disabled={disabled}
                className={`pl-fc-pill tgt ${activeSt.on && activeSt.tgt === l ? "sel" : ""}`}
                onClick={() =>
                  updateBuildings((prev) =>
                    prev.map((st, i) => (i === activeIdx ? { ...st, on: true, tgt: l } : st))
                  )
                }
              >
                FC{l}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pl-fc-goal-box">
        <div className="pl-fc-goal-head">
          <span className="pl-fc-ed-lbl" style={{ margin: 0 }}>
            Set Target Across Active Buildings
          </span>
          <span className="pl-note" style={{ margin: 0, fontSize: ".68rem" }}>
            Medical auto-caps at FC 8
          </span>
        </div>
        <div className="pl-fc-pills">
          {Array.from({ length: 10 }, (_, k) => {
            const g = k + 1;
            return (
              <button
                key={g}
                type="button"
                className={`pl-fc-pill tgt ${officeTgt === g ? "sel" : ""}`}
                onClick={() =>
                  updateBuildings((prev) =>
                    prev.map((st, i) => {
                      if (!st.on) return st;
                      const cap = Math.min(g, FORT_BUILDINGS[i].maxLevel);
                      return cap > st.cur ? { ...st, tgt: cap } : { ...st, on: false };
                    })
                  )
                }
              >
                FC{g}
              </button>
            );
          })}
        </div>
      </div>

      {totals.count === 0 ? (
        <p className="bad" style={{ marginTop: 14 }}>
          Tap a building card above and pick a target FC to build your plan.
        </p>
      ) : (
        <div className="pl-fc-plan-list">
          <div className="pl-fc-plan-head">
            <strong>
              Your Plan ·{" "}
              {totals.count === 1
                ? `${FORT_BUILDINGS[buildings.findIndex((x) => x.on)].short} plan`
                : `${totals.count} buildings plan`}
            </strong>
            <span>
              {totals.steps} steps · {totals.count} building{totals.count === 1 ? "" : "s"} · click row to
              edit
            </span>
          </div>
          {FORT_BUILDINGS.map((bd, i) => {
            const st = buildings[i];
            if (!st.on) return null;
            const c = fcCostFor(i, st);
            return (
              <button
                key={bd.id}
                type="button"
                className="pl-fc-plan-row"
                onClick={() => setActiveIdx(i)}
              >
                <span className="pl-fc-pr-ico">
                  <FortBuildingIcon id={bd.id} icon={bd.icon} name={bd.name} />
                </span>
                <span className="pl-fc-pr-name">
                  <strong>{bd.name}</strong>
                  <small>
                    {lvLabel(st.cur)}
                    {st.step ? ` (${st.step}/5)` : ""} → FC{st.tgt}
                  </small>
                </span>
                <span className="pl-fc-pr-val">
                  {fmtN(c.fc)}
                  {c.ad ? <span className="adv">+{fmtN(c.ad)} AFC</span> : null}
                </span>
              </button>
            );
          })}
          <div className="pl-fc-plan-tot">
            <span className="pl-fc-tot-lbl">Total</span>
            <div className="pl-fc-tot-items">
              <span className="pl-fc-ti">
                <Image src="/assets/icons/core-normal.jpg" alt="FC" width={26} height={26} />
                {fmtN(totals.fc)}
              </span>
              {totals.ad > 0 && (
                <span className="pl-fc-ti adv">
                  <Image src="/assets/icons/core-adv.jpg" alt="AFC" width={26} height={26} />
                  {fmtN(totals.ad)}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {(own.f > 0 || own.a > 0) && totals.count > 0 && (
        <p className={needF || needA ? "bad" : "ok"} style={{ margin: "10px 0 0" }}>
          <strong>
            {needF || needA
              ? `Still needed: ${fmtN(needF)} Forticlad Cores${
                  totals.ad ? ` and ${fmtN(needA)} Advanced Cores` : ""
                }.`
              : "You have enough."}
          </strong>
        </p>
      )}
      {totals.gap && (
        <p className="pl-note" style={{ margin: "8px 0 0" }}>
          Medical Station has no FC 9–10 data and is capped at FC 8.
        </p>
      )}
    </CalculatorShell>
  );
}
