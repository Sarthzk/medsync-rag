import { NextResponse } from "next/server";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

/** Structured JSON of one processed report: `?id=` picks one, otherwise the most recent. */
export async function GET(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;

  const id = new URL(request.url).searchParams.get("id");
  let query = ctx.supabase
    .from("reports")
    .select("id, filename, created_at, structured_report")
    .eq("status", "ready");
  if (id) query = query.eq("id", id);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  // 22P02 = the id is not a valid uuid; report it as not found.
  if (error && error.code !== "22P02") {
    console.error("latest report failed:", error.message);
    return jsonError(500, "Could not load the latest report.", { structured_report: null });
  }
  if (!data) return jsonError(404, id ? "Report not found." : "No reports uploaded yet.", { structured_report: null });

  return NextResponse.json({
    report_id: data.id,
    file: data.filename,
    created_at: data.created_at,
    structured_report: data.structured_report,
  });
}
