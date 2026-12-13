"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISMISS_KEY = "medsync-install-dismissed";

/** Registers the service worker and offers "install" once: a button where the browser supports it, a hint on iPhone. */
export default function InstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  // Only ever mounted after sign-in on the client (the layout renders blank until then), so reading the browser here is safe.
  const [eligible] = useState(
    () => !(window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone || localStorage.getItem(DISMISS_KEY))
  );
  const [iosHint, setIosHint] = useState(() => eligible && /iphone|ipad|ipod/i.test(navigator.userAgent));

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (!eligible) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, [eligible]);

  if (!event && !iosHint) return null;
  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setEvent(null);
    setIosHint(false);
  };

  return (
    <div role="region" aria-label="Install MedSync" className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 pl-4 shadow-lg">
      <Download size={18} className="shrink-0 text-[#1B4332]" />
      <p className="flex-1 text-sm text-slate-700">
        {event ? "Install MedSync for quick access and reminders." : "To install: tap Share, then Add to Home Screen."}
      </p>
      {event && (
        <button
          onClick={async () => {
            await event.prompt();
            await event.userChoice;
            dismiss();
          }}
          className="rounded-full bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white"
        >
          Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Not now" className="p-1 text-slate-400 hover:text-slate-600">
        <X size={16} />
      </button>
    </div>
  );
}
