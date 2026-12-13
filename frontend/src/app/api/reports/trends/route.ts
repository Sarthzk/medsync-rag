import { NextResponse } from "next/server";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";
import { buildTrends } from "@/lib/rag/labs";

export const dynamic = "force-dynamic";

// shortcut: reads the newest 100 reports' saved JSON on each call, no lab table, so it is slow past
// a few hundred reports per user; at that point write one row per lab result at ingest and query that.
const MAX_REPORTS = 100;

/** Lab values that appear in two or more reports, oldest to newest, ready to chart. */
export async function GET(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;

  const { data, error } = await ctx.supabase
    .from("reports")
    .select("id, created_at, structured_report")
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(MAX_REPORTS);
  if (error) {
    console.error("trends failed:", error.message);
    return jsonError(500, "Could not load trends.");
  }
  return NextResponse.json({ trends: buildTrends(data ?? []) });
}
