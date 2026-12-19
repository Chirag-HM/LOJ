"use client";

import { useEffect, useState } from "react";
import { CalculatorShell } from "@/components/planner/CalculatorShell";
import checklistDefaults from "@/data/calculators/checklist.json";
import { fmtC, fmtN, fmtT } from "@/lib/calculators/format";
import {
  SPEEDUP_TYPES,
  calcResourceGoal,
  calcSpeedups,
  calcUpgrade
} from "@/lib/calculators/utilities";
import type { ChecklistStore, PlanItem, ToolMeta } from "@/lib/calculators/types";
import { KEYS, readJson, writeJson } from "@/lib/storage";

export function MyPlanView({
  meta,
  plan,
  onRemove,
  onClear
}: {
  meta: ToolMeta;
  plan: PlanItem[];
  onRemove: (idx: number) => void;
  onClear: () => void;
}) {
  const totals: Record<string, number> = {};
  plan.forEach((p) => {
    p.items.forEach(([name, qty]) => {
      totals[name] = (totals[name] || 0) + qty;
    });
  });
  const names = Object.keys(totals);
  const pf = (x: number) => (x >= 1e6 ? fmtC(x) : fmtN(x));

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Everything you added from the calculators, with one combined total. It is saved in this browser. Resources with the same name are added together."
      extra={
        <div className="pl-card">
          <h2>Added items</h2>
          <ul className="pl-tasks">
            {plan.length ? (
              plan.map((p, i) => (
                <li key={`${p.title}-${i}`}>
                  <span>
                    {p.title}: {p.items.map(([n, q]) => `${pf(q)} ${n}`).join(", ")}
                  </span>
                  <button
                    type="button"
                    className="pl-x"
                    aria-label={`Remove ${p.title}`}
                    onClick={() => onRemove(i)}
                  >
                    ×
                  </button>
                </li>
              ))
            ) : (
              <li className="pl-note">No items yet.</li>
            )}
          </ul>
          <button type="button" className="pl-btn alt" onClick={onClear}>
            Clear plan
          </button>
        </div>
      }
    >
      <h2 style={{ marginBottom: 8 }}>Total needed</h2>
      <div className="pl-scroll">
        {names.length ? (
          <table className="pl-table">
            <thead>
              <tr>
                <th>Resource</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {names.map((n) => (
                <tr key={n}>
                  <td>{n}</td>
                  <td>{pf(totals[n])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="pl-note">
            Nothing here yet. Open a tool, then tap Add to my plan under its result.
          </p>
        )}
      </div>
    </CalculatorShell>
  );
}

export function UpgradeCalc({ meta }: { meta: ToolMeta }) {
  const [from, setFrom] = useState(5);
  const [to, setTo] = useState(15);
  const [cost0, setCost0] = useState(10000);
  const [cg, setCg] = useState(25);
  const [time0, setTime0] = useState(30);
  const [tg, setTg] = useState(30);
  const [bonus, setBonus] = useState(0);

  const res = calcUpgrade({
    from,
    to,
    cost0,
    costGrowthPct: cg,
    time0Min: time0,
    timeGrowthPct: tg,
    buildSpeedBonusPct: bonus
  });

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Total cost and build time for a run of levels. Enter the cost of your next upgrade and how much each level adds."
      result={
        res.error ? (
          <p className="bad">{res.error}</p>
        ) : (
          <>
            <p>
              Levels {Math.floor(from)} to {Math.floor(to)} ({res.count} upgrades)
            </p>
            <p className="pl-big">{fmtN(res.cost)}</p>
            <p>total resources</p>
            <p className="pl-big">{fmtT(res.timeMin)}</p>
            <p>total build time</p>
            <p className="pl-note">
              Last upgrade alone: {fmtN(res.lastCost)} and {fmtT(res.lastTimeMin)}.
            </p>
          </>
        )
      }
      extra={
        <p className="pl-note">
          Tip: check two consecutive levels in-game. Growth % = (second cost ÷ first cost − 1) × 100.
        </p>
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="u1">Current level</label>
          <input id="u1" type="number" min={0} value={from} onChange={(e) => setFrom(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u2">Target level</label>
          <input id="u2" type="number" min={1} value={to} onChange={(e) => setTo(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u3">Cost of next upgrade</label>
          <input id="u3" type="number" min={0} value={cost0} onChange={(e) => setCost0(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u4">Cost growth per level (%)</label>
          <input id="u4" type="number" min={0} step="0.1" value={cg} onChange={(e) => setCg(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u5">Time of next upgrade (minutes)</label>
          <input id="u5" type="number" min={0} value={time0} onChange={(e) => setTime0(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u6">Time growth per level (%)</label>
          <input id="u6" type="number" min={0} step="0.1" value={tg} onChange={(e) => setTg(Number(e.target.value) || 0)} />
        </div>
        <div>
          <label htmlFor="u7">Build speed bonus (%)</label>
          <input id="u7" type="number" min={0} step="0.1" value={bonus} onChange={(e) => setBonus(Number(e.target.value) || 0)} />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function SpeedupsCalc({ meta }: { meta: ToolMeta }) {
  const [counts, setCounts] = useState<number[]>(() => SPEEDUP_TYPES.map(() => 0));
  const [days, setDays] = useState(3);
  const [hours, setHours] = useState(0);
  const [mins, setMins] = useState(0);

  const res = calcSpeedups(counts, days, hours, mins);

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Add up your speed-up stash and see if it covers what you want to finish."
      result={
        <>
          <p>You own</p>
          <p className="pl-big">{fmtT(res.ownMin)}</p>
          <p>You need</p>
          <p className="pl-big">{fmtT(res.needMin)}</p>
          <p className={res.diffMin >= 0 ? "ok" : "bad"}>
            <strong>
              {res.diffMin >= 0
                ? `Covered. You will have ${fmtT(res.diffMin)} left over.`
                : `Short by ${fmtT(-res.diffMin)}.`}
            </strong>
          </p>
        </>
      }
    >
      <div className="pl-grid">
        {SPEEDUP_TYPES.map((t, i) => (
          <div key={t.label}>
            <label htmlFor={`sp-${i}`}>{t.label}</label>
            <input
              id={`sp-${i}`}
              type="number"
              min={0}
              value={counts[i]}
              onChange={(e) => {
                const v = Math.max(0, Number(e.target.value) || 0);
                setCounts((prev) => prev.map((x, idx) => (idx === i ? v : x)));
              }}
            />
          </div>
        ))}
      </div>
      <h2 style={{ marginTop: 18, marginBottom: 8 }}>Time you need to cover</h2>
      <div className="pl-grid">
        <div>
          <label htmlFor="sd">Days</label>
          <input id="sd" type="number" min={0} value={days} onChange={(e) => setDays(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="sh">Hours</label>
          <input id="sh" type="number" min={0} value={hours} onChange={(e) => setHours(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="sm">Minutes</label>
          <input id="sm" type="number" min={0} value={mins} onChange={(e) => setMins(Math.max(0, Number(e.target.value) || 0))} />
        </div>
      </div>
    </CalculatorShell>
  );
}

export function ResourceGoalCalc({ meta }: { meta: ToolMeta }) {
  const [have, setHave] = useState(250000);
  const [need, setNeed] = useState(1200000);
  const [income, setIncome] = useState(40000);
  const [spend, setSpend] = useState(5000);
  const [extra, setExtra] = useState(0);

  const res = calcResourceGoal({ have, need, incomePerHr: income, spendPerHr: spend, extra });
  const eta =
    res.status === "wait"
      ? new Date(Date.now() + res.hours * 3600000).toLocaleString([], {
          weekday: "short",
          hour: "numeric",
          minute: "2-digit"
        })
      : "";

  return (
    <CalculatorShell
      meta={meta}
      subtitle="How long until you can afford that big upgrade?"
      result={
        res.status === "ready" ? (
          <p className="ok pl-big">You can afford it now.</p>
        ) : res.status === "never" ? (
          <p className="bad">
            <strong>
              Spending is as high as income, so you never reach the goal. Raise income or cut
              spending.
            </strong>
          </p>
        ) : (
          <>
            <p>Still needed: {fmtN(res.missing)}</p>
            <p>Net income: {fmtN(res.netPerHr)} per hour</p>
            <p className="pl-big">{fmtT(res.hours * 60)}</p>
            <p>Around {eta} your time.</p>
          </>
        )
      }
    >
      <div className="pl-grid">
        <div>
          <label htmlFor="r1">You have now</label>
          <input id="r1" type="number" min={0} value={have} onChange={(e) => setHave(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="r2">You need</label>
          <input id="r2" type="number" min={0} value={need} onChange={(e) => setNeed(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="r3">Income per hour</label>
          <input id="r3" type="number" min={0} value={income} onChange={(e) => setIncome(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="r4">Spending per hour</label>
          <input id="r4" type="number" min={0} value={spend} onChange={(e) => setSpend(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div>
          <label htmlFor="r5">Extra one-off rewards</label>
          <input id="r5" type="number" min={0} value={extra} onChange={(e) => setExtra(Math.max(0, Number(e.target.value) || 0))} />
        </div>
      </div>
    </CalculatorShell>
  );
}

const defaultChecklist = (): ChecklistStore => ({
  daily: checklistDefaults.daily.map((t) => ({ t, d: false })),
  weekly: checklistDefaults.weekly.map((t) => ({ t, d: false }))
});

export function ChecklistCalc({ meta }: { meta: ToolMeta }) {
  const [mode, setMode] = useState<"daily" | "weekly">("daily");
  const [store, setStore] = useState<ChecklistStore>(() => defaultChecklist());
  const [input, setInput] = useState("");

  useEffect(() => {
    const saved = readJson<Partial<ChecklistStore> | null>(KEYS.CHECKLIST, null);
    if (saved && Array.isArray(saved.daily) && Array.isArray(saved.weekly)) {
      setStore({ daily: saved.daily, weekly: saved.weekly });
    }
  }, []);

  const updateStore = (fn: (prev: ChecklistStore) => ChecklistStore) => {
    setStore((prev) => {
      const next = fn(prev);
      writeJson(KEYS.CHECKLIST, next);
      return next;
    });
  };

  const addTask = () => {
    const v = input.trim();
    if (!v) return;
    updateStore((prev) => ({
      ...prev,
      [mode]: [...prev[mode], { t: v, d: false }]
    }));
    setInput("");
  };

  const list = store[mode];

  return (
    <CalculatorShell
      meta={meta}
      subtitle="Tick things off as you play. Your list is saved in this browser."
    >
      <div className="pl-row-wrap" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className={`pl-btn ${mode === "daily" ? "" : "alt"}`}
          onClick={() => setMode("daily")}
        >
          Daily
        </button>
        <button
          type="button"
          className={`pl-btn ${mode === "weekly" ? "" : "alt"}`}
          onClick={() => setMode("weekly")}
        >
          Weekly
        </button>
      </div>

      <ul className="pl-tasks">
        {list.length ? (
          list.map((it, i) => (
            <li key={`${it.t}-${i}`} className={it.d ? "done" : ""}>
              <input
                type="checkbox"
                checked={it.d}
                aria-label={it.t}
                onChange={() =>
                  updateStore((prev) => ({
                    ...prev,
                    [mode]: prev[mode].map((item, idx) =>
                      idx === i ? { ...item, d: !item.d } : item
                    )
                  }))
                }
              />
              <span>{it.t}</span>
              <button
                type="button"
                className="pl-x"
                aria-label={`Delete ${it.t}`}
                onClick={() =>
                  updateStore((prev) => ({
                    ...prev,
                    [mode]: prev[mode].filter((_, idx) => idx !== i)
                  }))
                }
              >
                ×
              </button>
            </li>
          ))
        ) : (
          <li className="pl-note">No tasks yet. Add one below.</li>
        )}
      </ul>

      <div className="pl-row">
        <input
          type="text"
          value={input}
          placeholder="Add your own task"
          aria-label="New task"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addTask();
          }}
        />
        <button type="button" className="pl-btn" onClick={addTask}>
          Add
        </button>
      </div>
      <p style={{ margin: "14px 0 0" }}>
        <button
          type="button"
          className="pl-btn alt"
          onClick={() =>
            updateStore((prev) => ({
              ...prev,
              [mode]: prev[mode].map((item) => ({ ...item, d: false }))
            }))
          }
        >
          Untick all
        </button>
      </p>
    </CalculatorShell>
  );
}
