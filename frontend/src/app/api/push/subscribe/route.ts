import { NextResponse } from "next/server";
import { z } from "zod";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";

const bodySchema = z.object({
  endpoint: z.url().max(2000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Saves this device's push subscription for the signed-in user (one row per device endpoint). */
export async function POST(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(422, "Invalid subscription.");
  const { endpoint, keys } = parsed.data;
  const { error } = await ctx.supabase
    .from("push_subscriptions")
    .upsert({ user_id: ctx.user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: "endpoint" });
  if (error) {
    console.error("save push subscription failed:", error.message);
    return jsonError(500, "Could not turn on notifications.");
  }
  return NextResponse.json({ ok: true });
}

/** Removes this device's subscription. */
export async function DELETE(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const parsed = z.object({ endpoint: z.string().max(2000) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(422, "Invalid request.");
  const { error } = await ctx.supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint);
  if (error) return jsonError(500, "Could not turn off notifications.");
  return NextResponse.json({ ok: true });
}
