import { describe, expect, it } from "vitest";
import {
  defaultStructuredReport,
  extractJsonObject,
  normalizeReportDate,
  sanitizeStructuredReport,
  stripHonorific,
  structuredReportMetadata,
  structuredReportToMarkdown,
  toNormToken,
} from "./report";

describe("normalizeReportDate", () => {
  it.each([
    ["2024-03-05", "2024-03-05"],
    ["2024-3-5", "2024-03-05"],
    ["05-03-2024", "2024-03-05"],
    ["05/03/2024", "2024-03-05"], // day first wins
    ["13/04/2024", "2024-04-13"],
    ["04/13/2024", "2024-04-13"], // not a valid day/month, falls back to month first
    ["5 Mar 2024", "2024-03-05"],
    ["5 march 2024", "2024-03-05"],
    ["12 DECEMBER 2023", "2023-12-12"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeReportDate(input)).toBe(expected);
  });

  it.each(["", "   ", "31/02/2024", "2024-13-01", "yesterday", "5 Smarch 2024", "05.03.2024"])(
    "rejects %j",
    (input) => {
      expect(normalizeReportDate(input)).toBe("");
    }
  );
});

describe("extractJsonObject", () => {
  it("parses plain JSON", () => {
    expect(extractJsonObject('{"a": 1}')).toEqual({ a: 1 });
  });

  it("finds the object inside code fences or prose", () => {
    expect(extractJsonObject('Here you go:\n```json\n{"a": {"b": 2}}\n```')).toEqual({ a: { b: 2 } });
  });

  it("returns {} for empty input, arrays and garbage", () => {
    expect(extractJsonObject("")).toEqual({});
    expect(extractJsonObject("[1, 2]")).toEqual({});
    expect(extractJsonObject("no json here")).toEqual({});
    expect(extractJsonObject("{broken")).toEqual({});
  });
});

describe("sanitizeStructuredReport", () => {
  it("returns the default for non-objects", () => {
    expect(sanitizeStructuredReport(null)).toEqual(defaultStructuredReport());
    expect(sanitizeStructuredReport("x")).toEqual(defaultStructuredReport());
    expect(sanitizeStructuredReport([])).toEqual(defaultStructuredReport());
  });

  it("trims, normalizes the date and drops junk entries", () => {
    const report = sanitizeStructuredReport({
      patient_name: "  Asha Rao ",
      report_date: "05/03/2024",
      report_type: " CBC ",
      diagnoses: ["Anaemia ", "", null, { nested: true }, 42],
      medications: "not a list",
      lab_results: [
        { name: " Hb ", value: 0, unit: "g/dL", reference_range: "12-16", flag: "L" },
        { name: "", value: "", unit: "", reference_range: "", flag: "" },
        "junk",
      ],
      doctor_notes: " rest ",
      raw_text: null,
    });

    expect(report.patient_name).toBe("Asha Rao");
    expect(report.report_date).toBe("2024-03-05");
    expect(report.report_type).toBe("CBC");
    expect(report.diagnoses).toEqual(["Anaemia", "42"]);
    expect(report.medications).toEqual([]);
    expect(report.lab_results).toEqual([
      { name: "Hb", value: "0", unit: "g/dL", reference_range: "12-16", flag: "L" },
    ]);
    expect(report.doctor_notes).toBe("rest");
    expect(report.raw_text).toBe("");
  });
});

describe("structuredReportMetadata", () => {
  it("builds normalized, filterable fields", () => {
    const meta = structuredReportMetadata({
      ...defaultStructuredReport(),
      patient_name: "Asha  Rao",
      report_date: "2024-03-05",
      report_type: "Blood  Test",
      diagnoses: ["Anaemia"],
    });
    expect(meta.patient_name_norm).toBe("asha rao");
    expect(meta.report_year_month).toBe("2024-03");
    expect(meta.report_type_norm).toBe("blood test");
    expect(Object.keys(meta).sort()).toEqual(
      ["patient_name", "patient_name_norm", "report_date", "report_type", "report_type_norm", "report_year_month"]
    );
  });

  it("leaves the month empty without a date", () => {
    expect(structuredReportMetadata(defaultStructuredReport()).report_year_month).toBe("");
  });
});

describe("structuredReportToMarkdown", () => {
  it("renders sections only when they have content", () => {
    const md = structuredReportToMarkdown(
      sanitizeStructuredReport({
        patient_name: "Asha Rao",
        diagnoses: ["Anaemia"],
        lab_results: [{ name: "Hb", value: "10", unit: "g/dL", reference_range: "12-16", flag: "L" }],
        raw_text: "short",
      }),
      "cbc.pdf"
    );
    expect(md).toContain("# Medical report (cbc.pdf)");
    expect(md).toContain("- **Patient:** Asha Rao");
    expect(md).toContain("## Diagnoses\n- Anaemia");
    expect(md).toContain("| Hb | 10 | g/dL | 12-16 | L |");
    expect(md).not.toContain("## Medications");
    expect(md).not.toContain("Raw extracted text"); // <= 20 chars is skipped
  });

  it("includes long raw text", () => {
    const md = structuredReportToMarkdown(
      { ...defaultStructuredReport(), raw_text: "x".repeat(40) },
      "a.png"
    );
    expect(md).toContain("## Raw extracted text");
  });
});

describe("toNormToken", () => {
  it("lowercases and collapses whitespace", () => {
    expect(toNormToken("  Blood   TEST ")).toBe("blood test");
    expect(toNormToken("")).toBe("");
  });
});

describe("stripHonorific", () => {
  it("drops a leading title but keeps the name", () => {
    expect(stripHonorific("Master Sarthak Mohite")).toBe("Sarthak Mohite");
    expect(stripHonorific("Dr. Anita Rao")).toBe("Anita Rao");
    expect(stripHonorific("MRS SHARMA")).toBe("SHARMA");
  });
  it("leaves names that merely start with the same letters", () => {
    expect(stripHonorific("Mrinal Sen")).toBe("Mrinal Sen");
    expect(stripHonorific("Drake Miller")).toBe("Drake Miller");
  });
});

describe("medications", () => {
  it("keeps dose and timing from objects and lists names for older readers", () => {
    const r = sanitizeStructuredReport({
      medications: [{ name: "Metformin", dose: "500 mg", frequency: "twice a day", timing: "after food", duration: "30 days" }, "Aspirin"],
    });
    expect(r.medications).toEqual(["Metformin", "Aspirin"]);
    expect(r.medication_details[0]).toMatchObject({ dose: "500 mg", timing: "after food" });
    expect(r.medication_details[1]).toEqual({ name: "Aspirin", dose: "", frequency: "", timing: "", duration: "" });
  });
  it("reads an older saved report that has only plain names, and drops repeats and blanks", () => {
    const r = sanitizeStructuredReport({ medications: ["Metformin", " metformin ", "", 7] });
    expect(r.medications).toEqual(["Metformin", "7"]);
  });
  it("renders details into the text that gets embedded", () => {
    const md = structuredReportToMarkdown(
      sanitizeStructuredReport({ medications: [{ name: "Metformin", dose: "500 mg", frequency: "twice a day", duration: "for 30 days" }] }),
      "x.pdf"
    );
    expect(md).toContain("- Metformin: 500 mg, twice a day, for 30 days");
  });
});
