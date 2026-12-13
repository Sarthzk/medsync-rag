import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline | MedSync" };

/** Shown by the service worker when a page can't be loaded without a connection. */
export default function OfflinePage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-[#1B4332]/10 text-[#1B4332]">
        <WifiOff size={28} />
      </div>
      <h1 className="text-2xl font-bold text-[#1B4332]">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">
        MedSync needs a connection to open your reports. Your data isn&apos;t stored on this device. Reconnect and try again.
      </p>
    </div>
  );
}
