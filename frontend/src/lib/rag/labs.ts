/** Lab trends across reports: pure functions over the saved structured reports. */
import type { LabResult } from "./report";
import { toNormToken } from "./report";

export type TrendPoint = { date: string; value: number; flag: string; report_id: string };
export type Trend = {
  name: string;
  unit: string;
  low: number | null;
  high: number | null;
  points: TrendPoint[];
};

/** A plain number ("5.6", "1,200", "-3", "5.6 mg/dL"), or null for "N/A", "<0.5", "Positive", "". */
export function parseNumeric(raw: string): number | null {
  const m = /^\s*(-?\d[\d,]*(?:\.\d+)?|-?\.\d+)\s*[a-zA-Z%/µ^.\d]*\s*$/.exec(raw ?? "");
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** "13.0 - 17.0" or "13-17" gives both ends; "< 200" or "up to 200" gives only an upper end. */
export function parseRange(raw: string): { low: number | null; high: number | null } {
  const text = (raw ?? "").trim();
  const between = /(-?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(-?\d+(?:\.\d+)?)/i.exec(text);
  if (between) {
    const [low, high] = [Number(between[1]), Number(between[2])];
    return low <= high ? { low, high } : { low: null, high: null };
  }
  const upper = /^(?:<|<=|≤|up to|upto)\s*(\d+(?:\.\d+)?)/i.exec(text);
  if (upper) return { low: null, high: Number(upper[1]) };
  const lower = /^(?:>|>=|≥)\s*(\d+(?:\.\d+)?)/i.exec(text);
  if (lower) return { low: Number(lower[1]), high: null };
  return { low: null, high: null };
}

type ReportInput = { id: string; created_at: string; structured_report: { report_date?: string; lab_results?: LabResult[] } | null };

/**
 * One trend per lab name (case-insensitive) that has at least two numeric results on different
 * report dates. A report with no date falls back to the day it was uploaded. Two results on the
 * same date keep the later upload. Sorted by most data points first.
 */
export function buildTrends(reports: ReportInput[]): Trend[] {
  const byName = new Map<string, Trend & { byDate: Map<string, TrendPoint> }>();
  for (const r of [...reports].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const date = r.structured_report?.report_date || r.created_at.slice(0, 10);
    for (const lab of r.structured_report?.lab_results ?? []) {
      const key = toNormToken(lab.name);
      const value = parseNumeric(lab.value);
      if (!key || value === null) continue;
      let t = byName.get(key);
      if (!t) byName.set(key, (t = { name: lab.name.trim(), unit: lab.unit, low: null, high: null, points: [], byDate: new Map() }));
      t.byDate.set(date, { date, value, flag: lab.flag, report_id: r.id });
      t.unit = lab.unit || t.unit;
      const range = parseRange(lab.reference_range);
      if (range.low !== null || range.high !== null) ({ low: t.low, high: t.high } = range);
    }
  }
  return [...byName.values()]
    .map(({ byDate, ...t }) => ({ ...t, points: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) }))
    .filter((t) => t.points.length >= 2)
    .sort((a, b) => b.points.length - a.points.length || a.name.localeCompare(b.name));
}
