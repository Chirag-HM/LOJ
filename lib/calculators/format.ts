export const fmtN = (n: number): string => Math.round(n).toLocaleString("en-US");

export const fmtC = (n: number): string => {
  const a = Math.abs(n);
  const t = (x: number, d: number) => String(+x.toFixed(d));
  return a >= 1e9
    ? `${t(n / 1e9, 3)}B`
    : a >= 1e6
      ? `${t(n / 1e6, 3)}M`
      : a >= 1e3
        ? `${t(n / 1e3, 1)}K`
        : String(Math.round(n));
};

export function fmtT(min: number): string {
  if (!Number.isFinite(min)) return "never";
  let s = Math.round(min * 60);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  const p: string[] = [];
  if (d) p.push(`${d}d`);
  if (h) p.push(`${h}h`);
  if (m || !p.length) p.push(`${m}m`);
  return p.join(" ");
}

export function parseAmt(s: string | number | undefined | null): number {
  const m = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .match(/^(\d*\.?\d+)\s*([kmb])?$/i);
  if (!m) return 0;
  const multMap: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };
  const suffix = (m[2] || "").toLowerCase();
  return parseFloat(m[1]) * (multMap[suffix] || 1);
}

export const pct = (x: number): string => `${x.toFixed(2)}%`;
