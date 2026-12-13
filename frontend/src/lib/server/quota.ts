import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { DAILY_LIMITS, globalDailyLimit } from "@/lib/rag/config";
import { createAdminClient } from "./admin";

/**
 * Counts one use against the user's daily limit, then against the whole app's daily budget. Returns a ready 429/503 response when the call
 * must not proceed, or null when it may. Fails closed: if the counter is unreachable the request
 * is refused rather than letting AI spend go unmetered.
 */
export async function consumeQuota(
  supabase: SupabaseClient,
  kind: keyof typeof DAILY_LIMITS
): Promise<NextResponse | null> {
  const limit = DAILY_LIMITS[kind];
  const { data, error } = await supabase.rpc("consume_quota", { p_kind: kind, p_limit: limit });
  if (error) {
    console.error("consume_quota failed:", error.message);
    return NextResponse.json({ error: "Usage limits are temporarily unavailable. Please try again." }, { status: 503 });
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) {
    const what = kind === "chat" ? "questions" : "uploads";
    return NextResponse.json(
      { error: `You have reached today's limit of ${limit} ${what}. It resets tomorrow.` },
      { status: 429 }
    );
  }

  // Server-only counter (service role), so a user cannot spend or reset the shared budget.
  try {
    const { data: underBudget, error: budgetError } = await createAdminClient().rpc("consume_global_quota", {
      p_kind: kind,
      p_limit: globalDailyLimit(kind),
    });
    if (budgetError) throw new Error(budgetError.message);
    if (!underBudget) {
      return NextResponse.json(
        { error: "MedSync is very busy today and has reached its daily limit. Please try again tomorrow." },
        { status: 503 }
      );
    }
  } catch (e) {
    console.error("consume_global_quota failed:", e);
    return NextResponse.json({ error: "Usage limits are temporarily unavailable. Please try again." }, { status: 503 });
  }
  return null;
}
