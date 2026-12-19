export const fmtN = (n: number): string => Math.round(n || 0).toLocaleString("en-US");

export const fmtC = (n: number): string => {
  const a = Math.abs(n || 0);
  const t = (x: number, d: number) => String(+x.toFixed(d));
  return a >= 1e9
    ? `${t(n / 1e9, 2)}B`
    : a >= 1e6
      ? `${t(n / 1e6, 2)}M`
      : a >= 1e3
        ? `${t(n / 1e3, 1)}K`
        : String(Math.round(n || 0));
};

export function parseAmt(s: string | number | undefined | null): number {
  const m = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .match(/^(\d*\.?\d+)\s*([kmb])?$/i);
  if (!m) return 0;
  const mult: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };
  const suffix = (m[2] || "").toLowerCase();
  return parseFloat(m[1]) * (mult[suffix] || 1);
}

export function parseMins(s: string | number | undefined | null): number {
  const str = String(s ?? "")
    .trim()
    .replace(/,/g, "")
    .toLowerCase();
  const m = str.match(/^(\d*\.?\d+)\s*(d|h|m)?$/);
  if (!m) return 0;
  const v = parseFloat(m[1]);
  return m[2] === "d" ? v * 1440 : m[2] === "h" ? v * 60 : v;
}

export function todayIso(nowDate?: Date): string {
  const d = nowDate ?? new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
