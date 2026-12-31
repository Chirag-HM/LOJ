"use client";

import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  hint
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="setup-card" style={{ padding: "12px 14px" }}>
      <div className="mono" style={{ fontSize: ".64rem", color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".08em" }}>
        {label}
      </div>
      <div className="mono" style={{ fontSize: "1.65rem", fontWeight: 700, color: "var(--gold)", marginTop: 2 }}>
        {value}
      </div>
      {hint && <div style={{ fontSize: ".76rem", color: "var(--muted)", marginTop: 2 }}>{hint}</div>}
    </div>
  );
}

export function CoreRequirementCard({
  iconSrc,
  title,
  need,
  owned,
  onOwnedChange,
  subText,
  accent = false,
  statusCls = ""
}: {
  iconSrc: string;
  title: string;
  need: string;
  owned: number;
  onOwnedChange: (val: number) => void;
  subText: string;
  accent?: boolean;
  statusCls?: "ok" | "bad" | "";
}) {
  return (
    <div className={`calc-card ${accent ? "accent" : ""}`}>
      <span className="calc-card-img">
        <img src={iconSrc} alt={title} />
      </span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: ".86rem", color: "#f3ecdf" }}>{title}</div>
        <div className="mono" style={{ fontSize: "1.75rem", fontWeight: 700, color: accent ? "#ff9b42" : "var(--gold)" }}>
          {need}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
          <span className="mono" style={{ fontSize: ".64rem", color: "var(--muted)", textTransform: "uppercase" }}>
            Owned
          </span>
          <input
            type="number"
            min={0}
            value={owned}
            onChange={(e) => onOwnedChange(Math.max(0, Number(e.target.value) || 0))}
            style={{ width: 100, padding: "4px 7px", fontSize: ".78rem", background: "#080a0f", border: "1px solid #2d3548", borderRadius: 6, color: "var(--ink)" }}
          />
        </div>
        <div
          className="mono"
          style={{
            fontSize: ".66rem",
            textTransform: "uppercase",
            marginTop: 4,
            color: statusCls === "ok" ? "var(--ok)" : statusCls === "bad" ? "var(--bad)" : "var(--muted)"
          }}
        >
          {subText}
        </div>
      </div>
    </div>
  );
}

export function SectionHeaderBadge({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 14 }}>
      <span style={{ width: 52, height: 52, borderRadius: 11, background: "#11151e", border: "1px solid rgba(240,194,107,.3)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flex: "0 0 auto" }}>
        {icon}
      </span>
      <div>
        <h2 style={{ margin: 0, fontFamily: "Big Shoulders Display, sans-serif", fontSize: "1.8rem", textTransform: "uppercase", color: "#f3ecdf" }}>
          {title}
        </h2>
        {subtitle && <p style={{ margin: 0, fontSize: ".88rem", color: "var(--muted)" }}>{subtitle}</p>}
      </div>
    </div>
  );
}
