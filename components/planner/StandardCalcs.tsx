"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { CalculatorShell } from "@/components/planner/CalculatorShell";
import { ARMOR_NAMES, calcArmor } from "@/lib/calculators/armor";
import { COL_NAMES, COL_STAGES, COL_TIERS, calcCollection } from "@/lib/calculators/collection";
import { EQ_GEARS, EQ_MAGNETS, calcEquipment } from "@/lib/calculators/equipment";
import {
  LAB_RESOURCES,
  LAB_TECHS,
  LAB_TIERS,
  calcFcLab,
  labPresetLevels
} from "@/lib/calculators/fc-lab";
import { fmtC, fmtN, parseAmt, pct } from "@/lib/calculators/format";
import { HQ_NAMES, HQ_RANGES, HQ_TIERS, calcHeroEquip } from "@/lib/calculators/hero-equip";
import { HS_ROWS, HS_STAGES, calcHeroStar } from "@/lib/calculators/hero-star";
import { getBagAmount } from "@/lib/calculators/registry";
import {
  SAT_DATA,
  calcSatellite,
  satMaxLevel,
  type SatelliteRarity
} from "@/lib/calculators/satellites";
import { TOME_KNOWLEDGE, TOME_STATS, TOME_WISDOM, calcTome, tomeBonus } from "@/lib/calculators/tome";
import type { BestDayResult, PlanItem, ToolMeta } from "@/lib/calculators/types";
import { VIP_LEVELS, VIP_SKINS, calcVip } from "@/lib/calculators/vip";

interface CommonCalcProps {
  meta: ToolMeta;
  bagInv: Record<string, number>;
  bestDay: BestDayResult | null;
  onAddToPlan: (item: PlanItem) => void;
}

function useBagPrefill(bagInv: Record<string, number>, keys: string[]) {
  const [vals, setVals] = useState<string[]>(() => keys.map(() => ""));
  const [prefilled, setPrefilled] = useState(false);

  useEffect(() => {
    let any = false;
    const next = keys.map((k) => {
      const n = getBagAmount(bagInv, k);
      if (n > 0) {
        any = true;
        return String(n);
      }
      return "";
    });
    if (any) {
      setVals(next);
      setPrefilled(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bagInv]);

  const setAt = (idx: number, v: string) =>
    setVals((prev) => prev.map((x, i) => (i === idx ? v : x)));

  return { vals, setAt, prefilled };
}

export function SatelliteCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [rarity, setRarity] = useState<SatelliteRarity>("SSR");
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(90);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, ["Data Disks", "Planet Coins"]);

  const max = satMaxLevel(rarity);
  const step = SAT_DATA[rarity].step;
  const options = Array.from({ length: max / step + 1 }, (_, i) => i * step);

  const onRarityChange = (r: SatelliteRarity) => {
    const newMax = satMaxLevel(r);
    setRarity(r);
    setFrom(0);
    setTo(newMax);
  };

  const res = calcSatellite(rarity, from, to);
  const hd = parseAmt(vals[0]);
  const hc = parseAmt(vals[1]);
  const nd = Math.max(0, res.disks - hd);
  const nc = Math.max(0, res.coins - hc);

  const sumDisks = (r: SatelliteRarity) => SAT_DATA[r].d.reduce((a, b) => a + b, 0);
  const ssrTotal = sumDisks("SSR");
  const late = SAT_DATA.SSR.d.slice(80).reduce((a, b) => a + b, 0);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Data Disks and Planet Coins needed to take a satellite from one level to another. Data from Nick #368's Satellite Upgrade Guide."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `${rarity} satellite, level ${from} to ${to}`,
              items: (
                [
                  ["Data Disks", res.disks],
                  ["Planet Coins", res.coins]
                ] as [string, number][]
              ).filter((x) => x[1] > 0)
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target level must be higher than current level.</p>
        ) : (
          <>
            <p>
              Level {from} to {to}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              <div>
                <p className="pl-big">{fmtN(res.disks)}</p>
                <p>Data Disks</p>
              </div>
              <div>
                <p className="pl-big">{fmtN(res.coins)}</p>
                <p>Planet Coins</p>
              </div>
            </div>
            {(hd > 0 || hc > 0) && (
              <p className={nd || nc ? "bad" : "ok"}>
                <strong>
                  {nd || nc
                    ? `Still needed: ${fmtN(nd)} Data Disks and ${fmtN(nc)} Planet Coins.`
                    : "You have enough."}
                </strong>
              </p>
            )}
          </>
        )
      }
      extra={
        <>
          <div className="pl-card">
            <h2>Planet Coins per breakthrough</h2>
            <div className="pl-scroll">
              <table className="pl-table">
                <thead>
                  <tr>
                    <th>Satellite</th>
                    {[10, 20, 30, 40, 50, 60, 70, 80, 90].map((n) => (
                      <th key={n}>BT{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(["R", "SR", "SSR"] as const).map((k) => (
                    <tr key={k}>
                      <th>{k}</th>
                      {Array.from({ length: 9 }, (_, i) => (
                        <td key={i}>{SAT_DATA[k].c[i] ?? "–"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="pl-note" style={{ marginBottom: 0 }}>
              Full totals from level 0: R {fmtN(sumDisks("R"))} disks, SR {fmtN(sumDisks("SR"))} disks,
              SSR {fmtN(ssrTotal)} disks. The original guide lists the SSR total as{" "}
              {fmtN(ssrTotal - late)}, which leaves out levels 80 to 90 ({fmtN(late)} disks), so this
              site uses the level-by-level numbers.
            </p>
          </div>
          <div className="pl-card">
            <h2>Where to get Planet Coins</h2>
            <ul className="pl-ul">
              <li>Satellite Promo Pack</li>
              <li>Cosmic Exploration</li>
              <li>Space Project</li>
              <li>Satellite Weekly Pass</li>
              <li>Planet Coin Pack</li>
            </ul>
          </div>
        </>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="sat-r">Rarity</label>
          <select
            id="sat-r"
            value={rarity}
            onChange={(e) => onRarityChange(e.target.value as SatelliteRarity)}
          >
            <option value="R">Rare (R)</option>
            <option value="SR">SR</option>
            <option value="SSR">SSR</option>
          </select>
        </div>
        <div>
          <label htmlFor="sat-a">Current level</label>
          <select id="sat-a" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {options.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sat-b">Target level</label>
          <select id="sat-b" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {options.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sat-dk">Data Disks you have</label>
          <input
            id="sat-dk"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[0]}
            onChange={(e) => setAt(0, e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="sat-pc">Planet Coins you have</label>
          <input
            id="sat-pc"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[1]}
            onChange={(e) => setAt(1, e.target.value)}
          />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function FcLabCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [levels, setLevels] = useState<{ from: number; to: number }[]>(() => labPresetLevels("max"));
  const [troopTypes, setTroopTypes] = useState(1);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, LAB_RESOURCES);

  const res = calcFcLab(levels, troopTypes);
  const own = vals.map((v) => parseAmt(v));
  const hasOwn = own.some((x) => x > 0);
  const need = res.totals.map((x, k) => Math.max(0, x - own[k]));
  const f = (x: number, k: number) => (k === 0 ? fmtN(x) : fmtC(x));

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Plan Forticlad Lab research. Set a start and target level for each technology, and the planner adds up everything you need. Data from Nick #368's Forticlade Lab Guide."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.any
          ? {
              title: `FC Lab, ${troopTypes} troop ${troopTypes > 1 ? "types" : "type"}`,
              items: LAB_RESOURCES.map((r, k) => [r, res.totals[k]] as [string, number]).filter(
                (x) => x[1] > 0
              )
            }
          : null
      }
      result={
        !res.any ? (
          <p className="bad">
            Set a target level above the starting level for at least one technology.
          </p>
        ) : (
          <>
            <p>
              {troopTypes} troop {troopTypes > 1 ? "types" : "type"}
            </p>
            <p className="pl-big">{fmtN(res.totals[0])}</p>
            <p>Hyperalloy</p>
            <div className="pl-scroll" style={{ marginTop: 12 }}>
              <table className="pl-table">
                <thead>
                  <tr>
                    <th>Resource</th>
                    <th>Needed</th>
                    {hasOwn && <th>Still needed</th>}
                  </tr>
                </thead>
                <tbody>
                  {LAB_RESOURCES.map((r, k) => (
                    <tr key={r}>
                      <td>{r}</td>
                      <td>{f(res.totals[k], k)}</td>
                      {hasOwn && (
                        <td className={need[k] ? "bad" : "ok"}>
                          {need[k] ? f(need[k], k) : "Enough"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {res.highestLabLevel > 0 && (
              <p style={{ marginTop: 12 }}>
                Highest FC Lab level required: <strong>Lv. {res.highestLabLevel}</strong>
              </p>
            )}
            {hasOwn && need[0] > 0 && (
              <p className="pl-note">
                To buy the missing Hyperalloy: {fmtN(Math.ceil(need[0] / 3000) * 2500)} Forticlad
                Cores, or {fmtN(Math.ceil(need[0] / 50) * 265000)} Gold Cards (guide rates).
              </p>
            )}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Requirements</h2>
          <ul className="pl-ul" style={{ marginBottom: 14 }}>
            <li>FC Lab Lv. 2: Tier 1 and Tier 2 upgrades 3 to 4</li>
            <li>Tier 1 at Lv. 4: Tier 2 upgrade 4 to 5 (the guide calls it Stage 1 Lv. 4)</li>
            <li>FC Lab Lv. 3: Tier 2 upgrade 7 to 8</li>
            <li>FC Lab Lv. 4: Tier 3, first upgrade</li>
            <li>FC Lab Lv. 5: Tier 4, Troop Lv. 11 Bastion unlock</li>
          </ul>
          <h2>Hyperalloy exchange</h2>
          <ul className="pl-ul">
            <li>265,000 Gold Cards = 50 Hyperalloy</li>
            <li>2,500 Forticlad Cores = 3,000 Hyperalloy</li>
          </ul>
          <p className="pl-note" style={{ marginBottom: 0 }}>
            The guide lists this exchange as daily, so check the in-game limit.
          </p>
        </div>
      }
    >
      <div className="pl-row-wrap" style={{ marginBottom: 12 }}>
        <button type="button" className="pl-btn" onClick={() => setLevels(labPresetLevels("max"))}>
          Everything to max
        </button>
        <button
          type="button"
          className="pl-btn alt"
          onClick={() => setLevels(labPresetLevels("t11"))}
        >
          Up to T11 (tiers 1 to 4)
        </button>
        <button
          type="button"
          className="pl-btn alt"
          onClick={() => setLevels(labPresetLevels("none"))}
        >
          Clear
        </button>
      </div>
      <div className="pl-grid" style={{ marginBottom: 10 }}>
        <div>
          <label htmlFor="lab-n">Troop types (Shield, Bomber, Shooter)</label>
          <select
            id="lab-n"
            value={troopTypes}
            onChange={(e) => setTroopTypes(Number(e.target.value) || 1)}
          >
            <option value={1}>1</option>
            <option value={2}>2</option>
            <option value={3}>3</option>
          </select>
        </div>
      </div>

      <div className="pl-lrow pl-lrow-head">
        <span>Technology</span>
        <span>From</span>
        <span>To</span>
      </div>
      {LAB_TECHS.map((t, i) => {
        const max = LAB_TIERS[t.tier].length;
        const opts = Array.from({ length: max + 1 }, (_, l) => l);
        return (
          <div key={t.name} className="pl-lrow">
            <label htmlFor={`labf-${i}`} className="pl-lrow-lbl">
              {t.name}
            </label>
            <select
              id={`labf-${i}`}
              value={levels[i].from}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLevels((prev) => prev.map((x, idx) => (idx === i ? { ...x, from: v } : x)));
              }}
            >
              {opts.map((l) => (
                <option key={l} value={l}>
                  Lv {l}
                </option>
              ))}
            </select>
            <select
              aria-label={`Target level for ${t.name}`}
              value={levels[i].to}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLevels((prev) => prev.map((x, idx) => (idx === i ? { ...x, to: v } : x)));
              }}
            >
              {opts.map((l) => (
                <option key={l} value={l}>
                  Lv {l}
                </option>
              ))}
            </select>
          </div>
        );
      })}

      <p className="pl-note" style={{ margin: "14px 0 6px" }}>
        Resources you have (optional). You can type 5M, 800K or 1.2B.
      </p>
      <div className="pl-grid">
        {LAB_RESOURCES.map((r, k) => (
          <div key={r}>
            <label htmlFor={`lo-${k}`}>{r}</label>
            <input
              id={`lo-${k}`}
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={vals[k]}
              onChange={(e) => setAt(k, e.target.value)}
            />
          </div>
        ))}
      </div>
    </CalculatorShell>
  );
}

export function CollectionCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [fromIdx, setFromIdx] = useState(0);
  const [toIdx, setToIdx] = useState(COL_STAGES.length);
  const [pieces, setPieces] = useState(6);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, [
    "Common coins",
    "Rare coins",
    "Precious coins",
    "Legendary coins"
  ]);

  const res = calcCollection(fromIdx, toIdx, pieces);
  const have = vals.map((v) => parseAmt(v));
  const need = res.totals.map((x, k) => Math.max(0, x - have[k]));

  const allTotals = [0, 0, 0, 0];
  const tierRows = COL_TIERS.map((tr) => {
    const s = [0, 0, 0, 0];
    tr.stages.forEach((st) => {
      for (let k = 0; k < 4; k++) s[k] += Number(st[k + 1]);
    });
    s.forEach((x, k) => (allTotals[k] += x));
    return { name: tr.name, sums: s };
  });

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Trove coins needed to upgrade a collection piece, from Uncommon up to Exotic T4. Data from #217 WaysToDie's Collection Costs guide."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Collection ${fromIdx ? COL_STAGES[fromIdx - 1].name : "start"} to ${
                COL_STAGES[toIdx - 1].name
              }, ${pieces} ${pieces > 1 ? "pieces" : "piece"}`,
              items: COL_NAMES.map((n, k) => [`${n} coins`, res.totals[k]] as [string, number]).filter(
                (x) => x[1] > 0
              )
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target stage must be later than the stage you finished.</p>
        ) : (
          <>
            <p>
              {fromIdx ? COL_STAGES[fromIdx - 1].name : "Start"} to {COL_STAGES[toIdx - 1].name},{" "}
              {pieces} {pieces > 1 ? "pieces" : "piece"}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              {res.totals.map((x, k) => (
                <div key={COL_NAMES[k]}>
                  <p className="pl-big">{fmtN(x)}</p>
                  <p>{COL_NAMES[k]} coins</p>
                </div>
              ))}
            </div>
            {have.some((x) => x > 0) &&
              (need.some((x) => x > 0) ? (
                <p className="bad">
                  <strong>
                    Still needed:{" "}
                    {need
                      .map((x, k) => (x ? `${fmtN(x)} ${COL_NAMES[k]}` : ""))
                      .filter(Boolean)
                      .join(", ")}
                    .
                  </strong>
                </p>
              ) : (
                <p className="ok">
                  <strong>You have enough.</strong>
                </p>
              ))}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Totals per tier</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Tier</th>
                  {COL_NAMES.map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tierRows.map((tr) => (
                  <tr key={tr.name}>
                    <td>{tr.name}</td>
                    {tr.sums.map((x, k) => (
                      <td key={k}>{x ? fmtN(x) : "–"}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th>All tiers</th>
                  {allTotals.map((x, k) => (
                    <th key={k}>{fmtN(x)}</th>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="pl-note" style={{ marginBottom: 0 }}>
            One piece from Uncommon to Exotic T4 costs{" "}
            {allTotals.map((x, k) => `${fmtN(x)} ${COL_NAMES[k]}`).join(", ")}. All 6 pieces cost{" "}
            {allTotals.map((x, k) => `${fmtN(x * 6)} ${COL_NAMES[k]}`).join(", ")}.
          </p>
        </div>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="col-f">Last stage you finished</label>
          <select id="col-f" value={fromIdx} onChange={(e) => setFromIdx(Number(e.target.value))}>
            <option value={0}>Nothing yet</option>
            {COL_STAGES.map((s, i) => (
              <option key={s.name} value={i + 1}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="col-t">Target stage</label>
          <select id="col-t" value={toIdx} onChange={(e) => setToIdx(Number(e.target.value))}>
            {COL_STAGES.map((s, i) => (
              <option key={s.name} value={i + 1}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="col-p">Pieces to upgrade</label>
          <select id="col-p" value={pieces} onChange={(e) => setPieces(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="pl-note" style={{ margin: "14px 0 6px" }}>
        Trove coins you have (optional)
      </p>
      <div className="pl-grid">
        {COL_NAMES.map((n, k) => (
          <div key={n}>
            <label htmlFor={`cc-${k}`}>{n}</label>
            <input
              id={`cc-${k}`}
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={vals[k]}
              onChange={(e) => setAt(k, e.target.value)}
            />
          </div>
        ))}
      </div>
    </CalculatorShell>
  );
}

export function HeroEquipCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [from, setFrom] = useState(100);
  const [to, setTo] = useState(200);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, HQ_NAMES);

  const res = calcHeroEquip(from, to);
  const own = vals.map((v) => parseAmt(v));
  const need = res.totals.map((x, k) => Math.max(0, x - own[k]));
  const sums = [0, 1, 2].map((k) => HQ_RANGES.reduce((a, row) => a + row[k], 0));

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Bolts, Magnets and Potential Coils needed to level hero equipment and promote it through the Legendary and Exotic tiers."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Hero equip ${from} to ${to}`,
              items: HQ_NAMES.map((n, k) => [n, res.totals[k]] as [string, number]).filter(
                (x) => x[1] > 0
              )
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target level must be higher than current level.</p>
        ) : (
          <>
            <p>
              Level {from} to {to} ({HQ_TIERS[res.fromIdx]} to {HQ_TIERS[res.toIdx]})
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              {res.totals.map((x, k) => (
                <div key={HQ_NAMES[k]}>
                  <p className="pl-big">{fmtN(x)}</p>
                  <p>{HQ_NAMES[k]}</p>
                </div>
              ))}
            </div>
            {own.some((x) => x > 0) &&
              (need.some((x) => x > 0) ? (
                <p className="bad">
                  <strong>
                    Still needed:{" "}
                    {need
                      .map((x, k) => (x ? `${fmtN(x)} ${HQ_NAMES[k]}` : ""))
                      .filter(Boolean)
                      .join(", ")}
                    .
                  </strong>
                </p>
              ) : (
                <p className="ok">
                  <strong>You have enough.</strong>
                </p>
              ))}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Cost per range</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Levels</th>
                  <th>Tier</th>
                  <th>Bolts</th>
                  <th>Magnets</th>
                  <th>Coils</th>
                </tr>
              </thead>
              <tbody>
                {HQ_RANGES.map((row, i) => (
                  <tr key={i}>
                    <td>
                      {100 + i * 20} to {120 + i * 20}
                    </td>
                    <td>
                      {HQ_TIERS[i]} to {HQ_TIERS[i + 1]}
                    </td>
                    <td>{fmtN(row[0])}</td>
                    <td>{fmtN(row[1])}</td>
                    <td>{fmtN(row[2])}</td>
                  </tr>
                ))}
                <tr>
                  <th>100 to 200</th>
                  <th />
                  {sums.map((x, k) => (
                    <th key={k}>{fmtN(x)}</th>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="hq-f">Current level</label>
          <select id="hq-f" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {[100, 120, 140, 160, 180].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="hq-t">Target level</label>
          <select id="hq-t" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {[120, 140, 160, 180, 200].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="pl-note" style={{ margin: "14px 0 6px" }}>
        Resources you have (optional). You can type 200K.
      </p>
      <div className="pl-grid">
        {HQ_NAMES.map((n, k) => (
          <div key={n}>
            <label htmlFor={`hq-${k}`}>{n}</label>
            <input
              id={`hq-${k}`}
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={vals[k]}
              onChange={(e) => setAt(k, e.target.value)}
            />
          </div>
        ))}
      </div>
    </CalculatorShell>
  );
}

function HsStars({ idx }: { idx: number }) {
  if (!idx) {
    return (
      <span className="pl-vs-stars">
        {Array.from({ length: 5 }, (_, k) => (
          <span key={k} className="s-empty">
            ★
          </span>
        ))}
      </span>
    );
  }
  const lbl = HS_STAGES[idx - 1].label;
  const mFull = lbl.match(/^(\d)★ \(Full\)/);
  const mPart = lbl.match(/^(\d)★ Part (\d)/);
  const full = mFull ? Number(mFull[1]) : mPart ? Number(mPart[1]) - 1 : 0;
  const partial = mPart ? 1 : 0;
  return (
    <span className="pl-vs-stars">
      {Array.from({ length: 5 }, (_, k) => (
        <span
          key={k}
          className={k < full ? "s-full" : k === full && partial ? "s-part" : "s-empty"}
        >
          ★
        </span>
      ))}
    </span>
  );
}

export function HeroStarCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [fromIdx, setFromIdx] = useState(0);
  const [toIdx, setToIdx] = useState(HS_STAGES.length);
  const [count, setCount] = useState(1);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, ["Hero Shards"]);

  const res = calcHeroStar(fromIdx, toIdx, count);
  const have = parseAmt(vals[0]);
  const need = Math.max(0, res.shards - have);
  const perHero = res.valid ? res.shards / count : 0;
  const aLbl = fromIdx ? HS_STAGES[fromIdx - 1].label : "Not recruited";
  const bLbl = HS_STAGES[toIdx - 1].label;
  const totalAll = HS_ROWS.reduce((acc, row) => acc + row.slice(1).reduce((a, b) => a + b, 0), 0);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Hero shards needed to recruit a hero and upgrade through Star 1 to Star 5. Data from SgtCharles's Hero Star chart."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Hero Star ${aLbl} to ${bLbl}, ${count} ${count > 1 ? "heroes" : "hero"}`,
              items: [["Hero Shards", res.shards]]
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target stage must be later than the stage you finished.</p>
        ) : (
          <>
            <p>
              {aLbl} to {bLbl}, {count} {count > 1 ? "heroes" : "hero"}
            </p>
            <p className="pl-big">{fmtN(res.shards)}</p>
            <p>Hero Shards</p>
            {have > 0 && (
              <p className={need ? "bad" : "ok"}>
                <strong>
                  {need ? `Still needed: ${fmtN(need)} Hero Shards.` : "You have enough."}
                </strong>
              </p>
            )}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Shards per star</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Star</th>
                  <th>Recruit</th>
                  <th>P1</th>
                  <th>P2</th>
                  <th>P3</th>
                  <th>P4</th>
                  <th>P5</th>
                  <th>P6</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {HS_ROWS.map((row) => {
                  const tot = row.slice(1).reduce((a, b) => a + b, 0);
                  return (
                    <tr key={row[0]}>
                      <td>{row[0]}★</td>
                      {row.slice(1).map((x, idx) => (
                        <td key={idx}>{x ? fmtN(x) : "–"}</td>
                      ))}
                      <td>
                        <strong>{fmtN(tot)}</strong>
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <th>Total</th>
                  <th colSpan={7} />
                  <th>{fmtN(totalAll)}</th>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      }
    >
      <div className="pl-vs-wrap">
        <div className="pl-vs-row">
          <div className="pl-vs-box">
            <div className="pl-vs-lbl">
              <span>Current</span>
              <span>
                Stage {fromIdx}/{HS_STAGES.length}
              </span>
            </div>
            <div className="pl-vs-ctrl">
              <span className="pl-vs-ico">
                <Image src="/assets/icons/hero-star.jpg" alt="Hero Star" width={42} height={42} />
              </span>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={fromIdx <= 0}
                onClick={() => setFromIdx((v) => Math.max(0, v - 1))}
              >
                ‹
              </button>
              <div className="pl-vs-val">
                <strong>{aLbl}</strong>
                <HsStars idx={fromIdx} />
              </div>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={fromIdx >= HS_STAGES.length - 1}
                onClick={() => {
                  const next = Math.min(HS_STAGES.length - 1, fromIdx + 1);
                  setFromIdx(next);
                  if (toIdx <= next) setToIdx(Math.min(HS_STAGES.length, next + 1));
                }}
              >
                ›
              </button>
            </div>
          </div>

          <div className="pl-vs-arrow" aria-hidden="true">
            »
          </div>

          <div className="pl-vs-box tgt">
            <div className="pl-vs-lbl">
              <span>Target</span>
              <span>{fmtN(perHero)} / hero</span>
            </div>
            <div className="pl-vs-ctrl">
              <span className="pl-vs-ico">
                <Image src="/assets/icons/hero-star.jpg" alt="Hero Star" width={42} height={42} />
              </span>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={toIdx <= 1}
                onClick={() => {
                  const next = Math.max(1, toIdx - 1);
                  setToIdx(next);
                  if (fromIdx >= next) setFromIdx(Math.max(0, next - 1));
                }}
              >
                ‹
              </button>
              <div className="pl-vs-val">
                <strong>{bLbl}</strong>
                <HsStars idx={toIdx} />
              </div>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={toIdx >= HS_STAGES.length}
                onClick={() => setToIdx((v) => Math.min(HS_STAGES.length, v + 1))}
              >
                ›
              </button>
            </div>
          </div>
        </div>

        <div className="pl-vs-meta">
          <div className="pl-vs-qty">
            <span className="lbl">Heroes</span>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setCount((c) => Math.max(1, c - 1))}
            >
              −
            </button>
            <strong className="qnum">{count}</strong>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setCount((c) => Math.min(10, c + 1))}
            >
              +
            </button>
            <span className="pl-note" style={{ margin: "0 0 0 6px" }}>
              {fmtN(res.shards)} total shards
            </span>
          </div>
          <button type="button" className="pl-vs-max" onClick={() => setToIdx(HS_STAGES.length)}>
            Max 5★
          </button>
        </div>
      </div>

      <div className="pl-grid">
        <div>
          <label htmlFor="hs-0">Shards you have (optional)</label>
          <input
            id="hs-0"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[0]}
            onChange={(e) => setAt(0, e.target.value)}
          />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function EquipmentCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(20);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, ["Gears", "Magnets"]);

  const res = calcEquipment(from, to);
  const ownG = parseAmt(vals[0]);
  const ownM = parseAmt(vals[1]);
  const ng = Math.max(0, res.gears - ownG);
  const nm = Math.max(0, res.magnets - ownM);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Gears and magnets needed to reform equipment, from level 1 to level 20."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Equipment ${from} to ${to}`,
              items: (
                [
                  ["Gears", res.gears],
                  ["Magnets", res.magnets]
                ] as [string, number][]
              ).filter((x) => x[1] > 0)
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target level must be higher than current level.</p>
        ) : (
          <>
            <p>
              Level {from} to {to}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              <div>
                <p className="pl-big">{fmtN(res.gears)}</p>
                <p>Gears</p>
              </div>
              <div>
                <p className="pl-big">{fmtN(res.magnets)}</p>
                <p>Magnets</p>
              </div>
            </div>
            {(ownG > 0 || ownM > 0) && (
              <p className={ng || nm ? "bad" : "ok"}>
                <strong>
                  {ng || nm
                    ? `Still needed: ${fmtN(ng)} Gears and ${fmtN(nm)} Magnets.`
                    : "You have enough."}
                </strong>
              </p>
            )}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Cost per level</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Level</th>
                  <th>Gears</th>
                  <th>Magnets</th>
                </tr>
              </thead>
              <tbody>
                {EQ_GEARS.map((g, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{fmtN(g)}</td>
                    <td>{EQ_MAGNETS[i] ? fmtN(EQ_MAGNETS[i]) : "–"}</td>
                  </tr>
                ))}
                <tr>
                  <td>20</td>
                  <td>?</td>
                  <td>?</td>
                </tr>
                <tr>
                  <th>Levels 1 to 19</th>
                  <th>{fmtN(EQ_GEARS.reduce((a, b) => a + b, 0))}</th>
                  <th>{fmtN(EQ_MAGNETS.reduce((a, b) => a + b, 0))}</th>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="eq-f">Current level</label>
          <select id="eq-f" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {Array.from({ length: 19 }, (_, i) => i + 1).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="eq-t">Target level</label>
          <select id="eq-t" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {Array.from({ length: 19 }, (_, i) => i + 2).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="pl-note" style={{ margin: "14px 0 6px" }}>
        Resources you have (optional)
      </p>
      <div className="pl-grid">
        <div>
          <label htmlFor="eq-0">Gears</label>
          <input
            id="eq-0"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[0]}
            onChange={(e) => setAt(0, e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="eq-1">Magnets</label>
          <input
            id="eq-1"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[1]}
            onChange={(e) => setAt(1, e.target.value)}
          />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function TomeCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(12);
  const [troopTypes, setTroopTypes] = useState(3);
  const [perTroop, setPerTroop] = useState(6);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, [
    "Seal of Wisdom",
    "Seal of Knowledge"
  ]);

  const res = calcTome(from, to, troopTypes, perTroop);
  const ownW = parseAmt(vals[0]);
  const ownK = parseAmt(vals[1]);
  const nw = Math.max(0, res.wisdom - ownW);
  const nk = Math.max(0, res.knowledge - ownK);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Seals of Wisdom and Knowledge needed to level up tomes, from level 0 to 12."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Tome ${from} to ${to}, ${res.count} ${res.count > 1 ? "tomes" : "tome"}`,
              items: [
                ["Seal of Wisdom", res.wisdom],
                ["Seal of Knowledge", res.knowledge]
              ]
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target level must be higher than current level.</p>
        ) : (
          <>
            <p>
              Level {from} to {to}, {res.count} {res.count > 1 ? "tomes" : "tome"}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              <div>
                <p className="pl-big">{fmtN(res.wisdom)}</p>
                <p>Seal of Wisdom</p>
              </div>
              <div>
                <p className="pl-big">{fmtN(res.knowledge)}</p>
                <p>Seal of Knowledge</p>
              </div>
            </div>
            <p style={{ marginTop: 12 }}>
              Statistics on each tome: {pct(TOME_STATS[from])} to{" "}
              <strong>{pct(TOME_STATS[to])}</strong>
            </p>
            {perTroop === 6 && (
              <p>
                Extra bonus for 6 tomes: {pct(tomeBonus(from))} to{" "}
                <strong>{pct(tomeBonus(to))}</strong>
              </p>
            )}
            {(ownW > 0 || ownK > 0) && (
              <p className={nw || nk ? "bad" : "ok"}>
                <strong>
                  {nw || nk
                    ? `Still needed: ${fmtN(nw)} Seal of Wisdom and ${fmtN(nk)} Seal of Knowledge.`
                    : "You have enough."}
                </strong>
              </p>
            )}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Cost per tome</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Upgrade</th>
                  <th>Wisdom</th>
                  <th>Knowledge</th>
                  <th>Stat each</th>
                  <th>Bonus (6 tomes)</th>
                </tr>
              </thead>
              <tbody>
                {TOME_WISDOM.map((w, i) => (
                  <tr key={i}>
                    <td>
                      {i} to {i + 1}
                    </td>
                    <td>{fmtN(w)}</td>
                    <td>{fmtN(TOME_KNOWLEDGE[i])}</td>
                    <td>{pct(TOME_STATS[i + 1])}</td>
                    <td>{(i + 1) % 3 === 0 ? pct(tomeBonus(i + 1)) : "–"}</td>
                  </tr>
                ))}
                <tr>
                  <th>Total</th>
                  <th>{fmtN(TOME_WISDOM.reduce((a, b) => a + b, 0))}</th>
                  <th>{fmtN(TOME_KNOWLEDGE.reduce((a, b) => a + b, 0))}</th>
                  <th />
                  <th />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="pl-note" style={{ marginBottom: 0 }}>
            The extra bonus is shown at levels 3, 6, 9 and 12. It applies once all 6 tomes of a troop
            type reach that level.
          </p>
        </div>
      }
    >
      <div className="pl-vs-wrap">
        <div className="pl-vs-row">
          <div className="pl-vs-box">
            <div className="pl-vs-lbl">
              <span>Current</span>
              <span>Stat {pct(TOME_STATS[from])}</span>
            </div>
            <div className="pl-vs-ctrl">
              <span className="pl-vs-ico">
                <Image src="/assets/icons/tome.jpg" alt="Tome" width={42} height={42} />
              </span>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={from <= 0}
                onClick={() => setFrom((v) => Math.max(0, v - 1))}
              >
                ‹
              </button>
              <div className="pl-vs-val">
                <strong>LV {from}</strong>
                <small>{from ? `Bonus ${pct(tomeBonus(from))}` : "Unupgraded"}</small>
              </div>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={from >= 11}
                onClick={() => {
                  const next = Math.min(11, from + 1);
                  setFrom(next);
                  if (to <= next) setTo(Math.min(12, next + 1));
                }}
              >
                ›
              </button>
            </div>
          </div>

          <div className="pl-vs-arrow" aria-hidden="true">
            »
          </div>

          <div className="pl-vs-box tgt">
            <div className="pl-vs-lbl">
              <span>Target</span>
              <span>Stat {pct(TOME_STATS[to])}</span>
            </div>
            <div className="pl-vs-ctrl">
              <span className="pl-vs-ico">
                <Image src="/assets/icons/tome.jpg" alt="Tome" width={42} height={42} />
              </span>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={to <= 1}
                onClick={() => {
                  const next = Math.max(1, to - 1);
                  setTo(next);
                  if (from >= next) setFrom(Math.max(0, next - 1));
                }}
              >
                ‹
              </button>
              <div className="pl-vs-val">
                <strong>LV {to}</strong>
                <small>
                  {perTroop === 6
                    ? `6-tome bonus ${pct(tomeBonus(to))}`
                    : `+${pct(TOME_STATS[to] - TOME_STATS[from])}`}
                </small>
              </div>
              <button
                type="button"
                className="pl-vs-btn"
                disabled={to >= 12}
                onClick={() => setTo((v) => Math.min(12, v + 1))}
              >
                ›
              </button>
            </div>
          </div>
        </div>

        <div className="pl-vs-meta">
          <div className="pl-vs-qty">
            <span className="lbl">Troop Types</span>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setTroopTypes((v) => Math.max(1, v - 1))}
            >
              −
            </button>
            <strong className="qnum">{troopTypes}</strong>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setTroopTypes((v) => Math.min(3, v + 1))}
            >
              +
            </button>
            <span className="lbl" style={{ marginLeft: 10 }}>
              Tomes / Troop
            </span>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setPerTroop((v) => Math.max(1, v - 1))}
            >
              −
            </button>
            <strong className="qnum">{perTroop}</strong>
            <button
              type="button"
              className="pl-qbtn"
              onClick={() => setPerTroop((v) => Math.min(6, v + 1))}
            >
              +
            </button>
            <span className="pl-note" style={{ margin: "0 0 0 6px" }}>
              {res.count} total
            </span>
          </div>
          <button
            type="button"
            className="pl-vs-max"
            onClick={() => {
              setTo(12);
              if (from >= 12) setFrom(0);
            }}
          >
            Max LV 12
          </button>
        </div>
      </div>

      <p className="pl-note" style={{ margin: "12px 0 6px" }}>
        Seals you have (optional)
      </p>
      <div className="pl-grid">
        <div>
          <label htmlFor="tm-0">Seal of Wisdom</label>
          <input
            id="tm-0"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[0]}
            onChange={(e) => setAt(0, e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="tm-1">Seal of Knowledge</label>
          <input
            id="tm-1"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[1]}
            onChange={(e) => setAt(1, e.target.value)}
          />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function ArmorCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(100);
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, ARMOR_NAMES);

  const res = calcArmor(from, to);
  const own = vals.map((v) => parseAmt(v));
  const need = res.totals.map((x, k) => Math.max(0, x - own[k]));

  const fromOptions = [...Array.from({ length: 80 }, (_, i) => i + 1), 90];
  const toOptions = [...Array.from({ length: 79 }, (_, i) => i + 2), 90, 100];
  const ranges: [number, number][] = [];
  for (let a = 1; a < 100; a = a === 1 ? 10 : a + 10) ranges.push([a, a === 1 ? 10 : a + 10]);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Resources needed to level up prisoner armor from level 1 to 100, including the breakthrough at every 10th level."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `Armor ${from} to ${to}`,
              items: ARMOR_NAMES.map((n, k) => [n, res.totals[k]] as [string, number]).filter(
                (x) => x[1] > 0
              )
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target level must be higher than current level.</p>
        ) : (
          <>
            <p>
              Level {from} to {to}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              {res.totals.map((x, k) => (
                <div key={ARMOR_NAMES[k]}>
                  <p className="pl-big">{fmtN(x)}</p>
                  <p>{ARMOR_NAMES[k]}</p>
                </div>
              ))}
            </div>
            {own.some((x) => x > 0) &&
              (need.some((x) => x > 0) ? (
                <p className="bad">
                  <strong>
                    Still needed:{" "}
                    {need
                      .map((x, k) => (x ? `${fmtN(x)} ${ARMOR_NAMES[k]}` : ""))
                      .filter(Boolean)
                      .join(", ")}
                    .
                  </strong>
                </p>
              ) : (
                <p className="ok">
                  <strong>You have enough.</strong>
                </p>
              ))}
          </>
        )
      }
      extra={
        <div className="pl-card">
          <h2>Totals per range</h2>
          <div className="pl-scroll">
            <table className="pl-table">
              <thead>
                <tr>
                  <th>Levels</th>
                  {ARMOR_NAMES.map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ranges.map(([a, b]) => {
                  const row = calcArmor(a, b).totals;
                  return (
                    <tr key={a}>
                      <td>
                        {a} to {b}
                      </td>
                      {row.map((x, k) => (
                        <td key={k}>{x ? fmtN(x) : "–"}</td>
                      ))}
                    </tr>
                  );
                })}
                <tr>
                  <th>1 to 100</th>
                  {calcArmor(1, 100).totals.map((x, k) => (
                    <th key={k}>{fmtN(x)}</th>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="pl-note" style={{ marginBottom: 0 }}>
            The guide&apos;s own grand total (139,850 / 990 / 410) leaves out the 1 to 10 row, and its
            summary shows 30 / 0 for the breakthrough to level 40 where the level-by-level pages show
            60 / 15. This site uses the level-by-level numbers.
          </p>
        </div>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="am-f">Current level</label>
          <select id="am-f" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {fromOptions.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="am-t">Target level</label>
          <select id="am-t" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {toOptions.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="pl-note" style={{ margin: "14px 0 6px" }}>
        Resources you have (optional). You can type 5K or 1.2M.
      </p>
      <div className="pl-grid">
        {ARMOR_NAMES.map((n, k) => (
          <div key={n}>
            <label htmlFor={`am-${k}`}>{n}</label>
            <input
              id={`am-${k}`}
              type="text"
              inputMode="decimal"
              placeholder="0"
              value={vals[k]}
              onChange={(e) => setAt(k, e.target.value)}
            />
          </div>
        ))}
      </div>
    </CalculatorShell>
  );
}

export function VipCalc({ meta, bagInv, bestDay, onAddToPlan }: CommonCalcProps) {
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(12);
  const [addMode, setAddMode] = useState<"dia" | "exp">("dia");
  const { vals, setAt, prefilled } = useBagPrefill(bagInv, ["VIP Points", "Diamonds"]);

  const res = calcVip(from, to);
  const ownExp = parseAmt(vals[0]);
  const ownDia = parseAmt(vals[1]);
  const remExp = Math.max(0, res.exp - ownExp);
  const remDia = Math.max(0, remExp * 2 - ownDia);
  const tv = VIP_LEVELS[to - 1];
  const totalExp = VIP_LEVELS.reduce((a, v) => a + v.exp, 0);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="VIP points, Diamonds, unlocks and permanent skins from VIP 1 to VIP 12. Data from Nick #368's VIP guides."
      bagPrefilled={prefilled}
      bestDay={bestDay}
      onAddToPlan={onAddToPlan}
      planItem={
        res.valid
          ? {
              title: `VIP ${from} to VIP ${to}`,
              items: [addMode === "exp" ? ["VIP Points", res.exp] : ["Diamonds", res.diamonds]]
            }
          : null
      }
      result={
        !res.valid ? (
          <p className="bad">Target VIP level must be higher than current VIP level.</p>
        ) : (
          <>
            <p>
              VIP {from} to VIP {to}
            </p>
            <div className="pl-grid" style={{ marginTop: 8 }}>
              <div>
                <p className="pl-big">{fmtN(res.exp)}</p>
                <p>VIP Points</p>
              </div>
              <div>
                <p className="pl-big">{fmtN(res.diamonds)}</p>
                <p>Diamonds (if buying)</p>
              </div>
            </div>
            {(ownExp > 0 || ownDia > 0) &&
              (remDia > 0 ? (
                <p className="bad">
                  <strong>
                    Still needed: {fmtN(remExp)} VIP Points (or {fmtN(remDia)} more Diamonds).
                  </strong>
                </p>
              ) : (
                <p className="ok">
                  <strong>You have enough.</strong>
                </p>
              ))}
            <p style={{ marginTop: 12 }}>
              <strong>VIP {to} highlights:</strong> {tv.neu ? `${tv.neu} · ` : ""}
              {tv.buffs}
            </p>
          </>
        )
      }
      extra={
        <>
          <div className="pl-card">
            <h2>VIP cost, unlocks and buffs</h2>
            <div className="pl-scroll">
              <table className="pl-table">
                <thead>
                  <tr>
                    <th>VIP</th>
                    <th>EXP to reach</th>
                    <th>Diamonds</th>
                    <th style={{ textAlign: "left" }}>New unlock</th>
                    <th style={{ textAlign: "left" }}>Buffs</th>
                  </tr>
                </thead>
                <tbody>
                  {VIP_LEVELS.map((v) => (
                    <tr key={v.lv}>
                      <td>
                        <strong>VIP {v.lv}</strong>
                      </td>
                      <td>{v.exp ? fmtN(v.exp) : "–"}</td>
                      <td>{v.exp ? fmtN(v.exp * 2) : "–"}</td>
                      <td style={{ textAlign: "left", whiteSpace: "normal", minWidth: 140 }}>
                        {v.neu || "–"}
                      </td>
                      <td style={{ textAlign: "left", whiteSpace: "normal", minWidth: 220 }}>
                        {v.buffs}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <th>Total</th>
                    <th>{fmtN(totalExp)}</th>
                    <th>{fmtN(totalExp * 2)}</th>
                    <th />
                    <th />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="pl-card">
            <h2>VIP skins (permanent)</h2>
            <div className="pl-scroll">
              <table className="pl-table">
                <thead>
                  <tr>
                    <th>Skin</th>
                    <th style={{ textAlign: "left" }}>Unlock</th>
                    <th style={{ textAlign: "left" }}>Slot</th>
                    <th style={{ textAlign: "left" }}>Buff</th>
                  </tr>
                </thead>
                <tbody>
                  {VIP_SKINS.map((k) => (
                    <tr key={k.name}>
                      <td>
                        <strong>{k.name}</strong>
                      </td>
                      <td style={{ textAlign: "left" }}>{k.unlock}</td>
                      <td style={{ textAlign: "left" }}>{k.slot}</td>
                      <td style={{ textAlign: "left" }}>{k.buff}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="pl-note" style={{ marginBottom: 0 }}>
              Buffs are active on possession.
            </p>
          </div>
        </>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="vp-f">Current VIP level</label>
          <select id="vp-f" value={from} onChange={(e) => setFrom(Number(e.target.value))}>
            {Array.from({ length: 11 }, (_, i) => i + 1).map((l) => (
              <option key={l} value={l}>
                VIP {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vp-t">Target VIP level</label>
          <select id="vp-t" value={to} onChange={(e) => setTo(Number(e.target.value))}>
            {Array.from({ length: 11 }, (_, i) => i + 2).map((l) => (
              <option key={l} value={l}>
                VIP {l}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vp-0">VIP points you have (optional)</label>
          <input
            id="vp-0"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[0]}
            onChange={(e) => setAt(0, e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vp-1">Diamonds you have (optional)</label>
          <input
            id="vp-1"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={vals[1]}
            onChange={(e) => setAt(1, e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="vp-m">Add to My Plan as</label>
          <select
            id="vp-m"
            value={addMode}
            onChange={(e) => setAddMode(e.target.value === "exp" ? "exp" : "dia")}
          >
            <option value="dia">Diamonds</option>
            <option value="exp">VIP Points</option>
          </select>
        </div>
      </div>
    </CalculatorShell>
  );
}
