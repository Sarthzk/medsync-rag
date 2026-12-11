import { extractJsonObject, normalizeReportDate, toNormToken } from "./report";

export const yearMonth = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

export function previousYearMonth(now: Date): string {
  return yearMonth(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * Turns the model's filter JSON into a flat {key: value} object matched by JSONB containment
 * against chunk metadata. Returns null when nothing usable was asked for.
 */
export function buildMetadataFilter(
  raw: string | Record<string, unknown>,
  now: Date = new Date()
): Record<string, string> | null {
  const parsed = typeof raw === "string" ? extractJsonObject(raw) : raw;
  const filters: Record<string, string> = {};

  const patient = toNormToken(text(parsed.patient_name));
  if (patient) filters.patient_name_norm = patient;

  const reportType = toNormToken(text(parsed.report_type));
  if (reportType) filters.report_type_norm = reportType;

  const scope = (text(parsed.date_scope) || "none").trim().toLowerCase();
  if (scope === "last_month") {
    filters.report_year_month = previousYearMonth(now);
  } else if (scope === "this_month") {
    filters.report_year_month = yearMonth(now);
  } else if (scope === "exact_month") {
    const ym = text(parsed.report_year_month).trim();
    if (/^\d{4}-\d{2}$/.test(ym)) filters.report_year_month = ym;
  } else if (scope === "exact_date") {
    const date = normalizeReportDate(text(parsed.report_date).trim());
    if (date) filters.report_date = date;
  }

  return Object.keys(filters).length ? filters : null;
}
