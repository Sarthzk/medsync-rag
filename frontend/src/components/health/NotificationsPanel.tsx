"use client";
import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Send } from "lucide-react";
import { apiFetch, readApiError } from "@/lib/api";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/push";

const NOTE: Partial<Record<PushState, string>> = {
  unsupported: "This browser can't show notifications. Reminders will come by email instead.",
  "needs-install": "On iPhone, add MedSync to your Home Screen first (Share, then Add to Home Screen), then open it from there to turn on notifications.",
  "not-configured": "Notifications aren't set up on the server yet. Reminders will come by email instead.",
  denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back.",
};

/** Turn notifications on or off for this device, and send a test. Email is the fallback. */
export function NotificationsPanel() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    getPushState().then(setState).catch(() => setState("unsupported"));
  }, []);

  const run = async (action: () => Promise<void>, done?: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setState(await getPushState());
      if (done) setMessage(done);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const sendTest = () =>
    run(async () => {
      const res = await apiFetch("/api/push/test", { method: "POST" });
      if (!res.ok) throw new Error(await readApiError(res, "Could not send the test."));
    }, "Test sent. It should appear in a few seconds.");

  if (!state) return null;
  const note = NOTE[state];

  return (
    <div className="flex flex-col gap-3 rounded-[2rem] border border-slate-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1B4332]/10 text-[#1B4332]">
          {state === "on" ? <Bell size={18} /> : <BellOff size={18} />}
        </div>
        <div className="text-sm">
          <p className="font-bold text-[#1B4332]">{state === "on" ? "Notifications are on for this device" : "Notifications are off for this device"}</p>
          <p className="mt-0.5 text-slate-500" aria-live="polite">{message ?? note ?? "Get a reminder at the times you set below."}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        {state === "off" && (
          <button onClick={() => run(enablePush, "Notifications are on.")} disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {busy && <Loader2 size={14} className="animate-spin" />} Turn on
          </button>
        )}
        {state === "on" && (
          <>
            <button onClick={sendTest} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-[#1B4332] disabled:opacity-60">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send test
            </button>
            <button onClick={() => run(disablePush, "Notifications are off.")} disabled={busy} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-500 disabled:opacity-60">
              Turn off
            </button>
          </>
        )}
      </div>
    </div>
  );
}
