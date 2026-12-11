import { describe, expect, it } from "vitest";
import { buildTrends, parseNumeric, parseRange } from "./labs";

describe("parseNumeric", () => {
  it.each([
    ["5.6", 5.6],
    ["5.6 mg/dL", 5.6],
    ["1,200", 1200],
    ["-3", -3],
    ["  7 %", 7],
  ])("reads %s", (raw, n) => expect(parseNumeric(raw)).toBe(n));
  it.each(["", "N/A", "<0.5", "Positive", "abc"])("skips %j", (raw) => expect(parseNumeric(raw)).toBeNull());
});

describe("parseRange", () => {
  it("reads two ends", () => expect(parseRange("13.0 - 17.0 g/dL")).toEqual({ low: 13, high: 17 }));
  it("reads 'to'", () => expect(parseRange("3.5 to 5.0")).toEqual({ low: 3.5, high: 5 }));
  it("reads an upper limit", () => expect(parseRange("< 200")).toEqual({ low: null, high: 200 }));
  it("reads a lower limit", () => expect(parseRange("> 40")).toEqual({ low: 40, high: null }));
  it("ignores text and reversed ranges", () => {
    expect(parseRange("Negative")).toEqual({ low: null, high: null });
    expect(parseRange("17 - 13")).toEqual({ low: null, high: null });
  });
});

const lab = (name: string, value: string, extra = {}) => ({ name, value, unit: "mg/dL", reference_range: "0 - 10", flag: "", ...extra });
const report = (id: string, created_at: string, date: string, labs: ReturnType<typeof lab>[]) => ({
  id,
  created_at,
  structured_report: { report_date: date, lab_results: labs },
});

describe("buildTrends", () => {
  it("groups one lab across reports in date order, ignoring case", () => {
    const t = buildTrends([
      report("b", "2026-05-02T00:00:00Z", "2026-05-01", [lab("Glucose", "110")]),
      report("a", "2026-03-02T00:00:00Z", "2026-03-01", [lab("glucose", "95")]),
    ]);
    expect(t).toHaveLength(1);
    expect(t[0].points.map((p) => p.value)).toEqual([95, 110]);
    expect(t[0].low).toBe(0);
    expect(t[0].high).toBe(10);
  });
  it("drops labs seen only once or with no numeric value", () => {
    const t = buildTrends([
      report("a", "2026-03-02T00:00:00Z", "2026-03-01", [lab("Glucose", "95"), lab("Uric acid", ""), lab("HIV", "Negative")]),
      report("b", "2026-05-02T00:00:00Z", "2026-05-01", [lab("Uric acid", ""), lab("HIV", "Negative")]),
    ]);
    expect(t).toEqual([]);
  });
  it("uses the upload day when the report has no date, and keeps the later upload for the same date", () => {
    const t = buildTrends([
      report("a", "2026-03-02T00:00:00Z", "", [lab("Glucose", "90")]),
      report("b", "2026-03-02T05:00:00Z", "2026-03-02", [lab("Glucose", "92")]),
      report("c", "2026-04-02T00:00:00Z", "2026-04-02", [lab("Glucose", "99")]),
    ]);
    expect(t[0].points.map((p) => [p.date, p.value])).toEqual([["2026-03-02", 92], ["2026-04-02", 99]]);
  });
  it("copes with reports that have no structured data", () => {
    expect(buildTrends([{ id: "x", created_at: "2026-03-02T00:00:00Z", structured_report: null }])).toEqual([]);
  });
});
