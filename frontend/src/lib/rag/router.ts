import { buildMetadataFilter } from "./filters";
import { normalizeIntent, type Intent } from "./intent";
import { extractJsonObject } from "./report";

export const ROUTER_SYSTEM_PROMPT = [
  "You prepare a medical assistant's reply. Return strict JSON only with keys: intent, filter, hyde.",
  "intent: RETRIEVAL | GENERAL_MEDICAL | CONVERSATIONAL",
  "- RETRIEVAL: asks about the user's uploaded reports, their own diagnoses/results/medications, or to extract/compare report-specific facts.",
  "- GENERAL_MEDICAL: general health knowledge not tied to uploaded reports.",
  "- CONVERSATIONAL: greetings, chitchat, non-medical talk with no substantive question.",
  "filter (only for RETRIEVAL, otherwise {}): {patient_name, report_type, date_scope, report_year_month, report_date}",
  "- date_scope: none | last_month | this_month | exact_date | exact_month.",
  "- report_year_month is YYYY-MM for exact_month; report_date is YYYY-MM-DD for exact_date.",
  "- Use empty strings when absent.",
  "hyde (only for RETRIEVAL, otherwise \"\"): a concise hypothetical report excerpt that would answer the query, using clinical terms likely to appear in reports. No uncertainty wording.",
].join("\n");

export type Route = { intent: Intent; filter: Record<string, string> | null; hyde: string };

/** Parses the router's JSON. Anything unusable falls back to retrieval with no filter, which grounds answers in the user's reports. */
export function parseRoute(raw: string, now: Date = new Date()): Route {
  const parsed = extractJsonObject(raw);
  if (!Object.keys(parsed).length) return { intent: "RETRIEVAL", filter: null, hyde: "" };
  const intent = normalizeIntent(String(parsed.intent ?? ""));
  const filterInput = parsed.filter;
  const filter =
    intent === "RETRIEVAL" && filterInput && typeof filterInput === "object"
      ? buildMetadataFilter(filterInput as Record<string, unknown>, now)
      : null;
  const hyde = intent === "RETRIEVAL" && typeof parsed.hyde === "string" ? parsed.hyde.trim() : "";
  return { intent, filter, hyde };
}
