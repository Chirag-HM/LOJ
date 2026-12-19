"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ToolIconView } from "@/components/planner/ToolIcons";
import type { BestDayResult, PlanItem, ToolMeta } from "@/lib/calculators/types";

interface CalculatorShellProps {
  meta: ToolMeta;
  subtitle: string;
  children: ReactNode;
  result?: ReactNode;
  planItem?: PlanItem | null;
  onAddToPlan?: (item: PlanItem) => void;
  bestDay?: BestDayResult | null;
  bagPrefilled?: boolean;
  extra?: ReactNode;
}

export function CalculatorShell({
  meta,
  subtitle,
  children,
  result,
  planItem,
  onAddToPlan,
  bestDay,
  bagPrefilled = false,
  extra
}: CalculatorShellProps) {
  const [added, setAdded] = useState(false);

  const handleAdd = () => {
    if (!planItem || !planItem.items.length || !onAddToPlan) return;
    onAddToPlan(planItem);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  };

  return (
    <section className="pl-sec">
      <div className="pl-sec-head">
        <span
          className="pl-sec-ico"
          style={{ borderColor: `${meta.color}55`, color: meta.color }}
        >
          <ToolIconView id={meta.id} icon={meta.icon} size={56} />
        </span>
        <div className="pl-sec-htxt">
          <h2>{meta.title}</h2>
          <p className="pl-sub">{subtitle}</p>
        </div>
      </div>

      <div className="pl-card">
        {bagPrefilled && (
          <div className="pl-bag-badge">
            Prefilled from your saved Bag Scanner inventory
          </div>
        )}
        {children}

        {result && (
          <div className="pl-out" aria-live="polite">
            {result}
          </div>
        )}

        {onAddToPlan && (
          <button
            type="button"
            className="pl-btn alt pl-add-btn"
            disabled={!planItem || !planItem.items.length}
            onClick={handleAdd}
          >
            {added ? "Added to my plan" : "Add to my plan"}
          </button>
        )}

        {bestDay && (
          <div className={`pl-best-day ${bestDay.live ? "live" : ""}`}>
            <span className="pl-bd-badge" aria-hidden="true">
              {bestDay.diff === null ? "📅" : bestDay.live ? "🔥" : "⏳"}
            </span>
            <div className="pl-bd-txt">
              <div className="pl-bd-kicker">
                {bestDay.diff === null
                  ? "Best Day to Spend"
                  : bestDay.live
                    ? "Active Today · Spend Now"
                    : `Best Chance · In ${bestDay.diff} Day${bestDay.diff === 1 ? "" : "s"}`}
              </div>
              <div className="pl-bd-title">
                {bestDay.diff === null
                  ? `Save for ${bestDay.fallbackTarget}`
                  : `${bestDay.name} · D${bestDay.evDay}`}
              </div>
              <div className="pl-bd-sub">
                {bestDay.diff === null
                  ? "Check Server 248 calendar for next rotation"
                  : `${bestDay.dateStr} · Server 248 Calendar`}
              </div>
            </div>
            <Link className="pl-bd-link" href="/">
              Calendar →
            </Link>
          </div>
        )}
      </div>

      {extra}
    </section>
  );
}
