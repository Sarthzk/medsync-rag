import { sendNotification, setVapidDetails } from "web-push";

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type PushResult = "sent" | "gone" | "failed";

let vapidReady = false;
/** True when VAPID keys are set; configures the push library once. */
export function pushConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  if (!vapidReady) {
    setVapidDetails(process.env.VAPID_SUBJECT || "mailto:noreply@example.com", pub, priv);
    vapidReady = true;
  }
  return true;
}

/** Sends one push. "gone" (404/410) means the browser dropped the subscription, so delete it. */
export async function sendPush(sub: PushSub, payload: { title: string; body: string; url?: string }): Promise<PushResult> {
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 3600 }
    );
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("push failed:", status ?? (e as Error).message);
    return "failed";
  }
}

export const emailConfigured = () => Boolean(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);

/** Sends one transactional email through Brevo's HTTP API. Returns false on any failure. */
export async function sendEmail(to: string, subject: string, html: string): Promise<boolean> {
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: "MedSync", email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email: to }],
        subject,
        htmlContent: html,
      }),
    });
    if (!res.ok) console.error("brevo failed:", res.status);
    return res.ok;
  } catch (e) {
    console.error("brevo failed:", (e as Error).message);
    return false;
  }
}
