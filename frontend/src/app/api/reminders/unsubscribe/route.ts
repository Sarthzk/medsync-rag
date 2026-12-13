import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/server/admin";
import { verifyUnsubscribeToken } from "@/lib/server/unsubscribeToken";

export const dynamic = "force-dynamic";

const page = (message: string, status = 200) =>
  new NextResponse(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MedSync</title><body style="font-family:system-ui;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#1B4332"><h1>MedSync</h1><p>${message}</p>`, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" },
  });

/** One-click opt-out from the link in a reminder email: no sign-in, the signed token is the proof. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const userId = params.get("u") ?? "";
  const secret = process.env.CRON_SECRET;
  if (!secret || !verifyUnsubscribeToken(userId, params.get("t") ?? "", secret)) {
    return page("This link is not valid.", 400);
  }
  const { error } = await createAdminClient().from("user_settings").update({ email_reminders: false }).eq("user_id", userId);
  if (error) {
    console.error("unsubscribe failed:", error.message);
    return page("Something went wrong. Please try again, or turn email reminders off in Settings.", 500);
  }
  return page("You will no longer get reminder emails. You can turn them back on in Settings.");
}
