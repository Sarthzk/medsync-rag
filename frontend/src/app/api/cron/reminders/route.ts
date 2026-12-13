import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/server/admin";
import { emailConfigured, pushConfigured, sendEmail, sendPush } from "@/lib/server/notify";
import { unsubscribeToken } from "@/lib/server/unsubscribeToken";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Brevo's free plan allows 300 emails a day for the whole app; stay under it. */
const EMAIL_DAILY_CAP = 250;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const authorized = (request: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
};

/**
 * Called every 5 minutes by Supabase pg_cron (see supabase/reminders-schedule.sql). Claims the
 * reminder slots that just came due (each slot at most once), then sends a push to each of the
 * user's devices, falling back to email when no push got through.
 */
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ ok: false }, { status: 401 });

  const admin = createAdminClient();
  const { data: due, error } = await admin.rpc("claim_due_reminders");
  if (error) {
    console.error("claim_due_reminders failed:", error.message);
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const canPush = pushConfigured();
  const canEmail = emailConfigured();
  let emailsToday = 0;
  if (canEmail) {
    const since = new Date(Date.now() - 24 * 3600e3).toISOString();
    const { count } = await admin
      .from("reminder_deliveries")
      .select("*", { count: "exact", head: true })
      .eq("channel", "email")
      .gte("created_at", since);
    emailsToday = count ?? 0;
  }

  const stats = { claimed: due?.length ?? 0, push: 0, email: 0, none: 0 };
  for (const slot of due ?? []) {
    const payload = {
      title: "Medicine reminder",
      body: `Time to take ${slot.medication_name}.`,
      url: "/medications",
    };
    let channel: "push" | "email" | "none" = "none";

    if (canPush) {
      const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", slot.user_id);
      for (const sub of subs ?? []) {
        const result = await sendPush(sub, payload);
        if (result === "sent") channel = "push";
        if (result === "gone") await admin.from("push_subscriptions").delete().eq("id", sub.id);
      }
    }

    const secret = process.env.CRON_SECRET!;
    if (channel === "none" && canEmail && slot.email_reminders && emailsToday < EMAIL_DAILY_CAP) {
      const { data } = await admin.auth.admin.getUserById(slot.user_id);
      const to = data?.user?.email;
      if (to) {
        const base = process.env.NEXT_PUBLIC_APP_URL ?? "";
        const optOut = `${base}/api/reminders/unsubscribe?u=${slot.user_id}&t=${unsubscribeToken(slot.user_id, secret)}`;
        const ok = await sendEmail(
          to,
          `Reminder: ${slot.medication_name}`,
          `<p>Time to take <strong>${esc(slot.medication_name)}</strong>.</p>` +
            `<p style="color:#666;font-size:12px">Sent by MedSync. <a href="${optOut}">Stop email reminders</a></p>`
        );
        if (ok) {
          channel = "email";
          emailsToday++;
        }
      }
    }

    await admin
      .from("reminder_deliveries")
      .update({ channel })
      .eq("reminder_id", slot.reminder_id)
      .eq("scheduled_for", slot.scheduled_for);
    stats[channel]++;
  }
  return NextResponse.json({ ok: true, ...stats });
}
