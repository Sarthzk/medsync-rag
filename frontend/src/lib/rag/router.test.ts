import { describe, expect, it } from "vitest";
import { sanitizeVerdict } from "./faithfulness";
import { parseRoute } from "./router";

const now = new Date("2026-12-12T00:00:00Z");

describe("parseRoute", () => {
  it("returns intent, filter and hyde for a report question", () => {
    const raw = JSON.stringify({
      intent: "RETRIEVAL",
      filter: { patient_name: " Sarthak Mohite ", date_scope: "last_month" },
      hyde: " Serum uric acid 5.1 mg/dL ",
    });
    expect(parseRoute(raw, now)).toEqual({
      intent: "RETRIEVAL",
      filter: { patient_name_norm: "sarthak mohite", report_year_month: "2026-11" },
      hyde: "Serum uric acid 5.1 mg/dL",
    });
  });

  it("drops filter and hyde for non-retrieval intents", () => {
    const raw = '{"intent":"GENERAL_MEDICAL","filter":{"patient_name":"x"},"hyde":"y"}';
    expect(parseRoute(raw, now)).toEqual({ intent: "GENERAL_MEDICAL", filter: null, hyde: "" });
  });

  it("accepts JSON wrapped in prose or code fences", () => {
    expect(parseRoute('```json\n{"intent":"CONVERSATIONAL"}\n```', now).intent).toBe("CONVERSATIONAL");
  });

  it("falls back to retrieval when the output is not JSON", () => {
    expect(parseRoute("sure!", now)).toEqual({ intent: "RETRIEVAL", filter: null, hyde: "" });
    expect(parseRoute("", now).intent).toBe("RETRIEVAL");
  });

  it("treats an unknown intent as conversational and ignores a non-object filter", () => {
    expect(parseRoute('{"intent":"???","filter":"x"}', now).intent).toBe("CONVERSATIONAL");
    expect(parseRoute('{"intent":"RETRIEVAL","filter":"x"}', now).filter).toBeNull();
  });
});

describe("verdict general_info", () => {
  it("keeps general-knowledge statements separate from unsupported claims", () => {
    const v = sanitizeVerdict({ confidence: 1, general_info: ["NZYMAX aids digestion", " "], unsupported_claims: [] });
    expect(v.general_info).toEqual(["NZYMAX aids digestion"]);
    expect(v.unsupported_claims).toEqual([]);
    expect(sanitizeVerdict({}).general_info).toEqual([]);
  });
});
