import { NextResponse } from "next/server";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";
import { pushConfigured, sendPush } from "@/lib/server/notify";

/** Sends a test notification to the signed-in user's own devices only. */
export async function POST(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  if (!pushConfigured()) return jsonError(503, "Notifications are not set up on the server yet.");

  const { data: subs, error } = await ctx.supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").limit(10);
  if (error) return jsonError(500, "Could not load your devices.");
  if (!subs?.length) return jsonError(404, "No device has notifications turned on yet.");

  let sent = 0;
  for (const sub of subs) {
    const result = await sendPush(sub, { title: "MedSync", body: "Notifications are working.", url: "/medications" });
    if (result === "sent") sent++;
    if (result === "gone") await ctx.supabase.from("push_subscriptions").delete().eq("id", sub.id);
  }
  if (!sent) return jsonError(502, "The notification could not be delivered. Try turning notifications off and on again.");
  return NextResponse.json({ sent });
}
