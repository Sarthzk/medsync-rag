"use client";
import { useEffect, useRef } from "react";
import { AlertCircle, Loader2, Trash2, X } from "lucide-react";

type Props = {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Destructive-action confirmation. Escape cancels (unless busy) and focus starts on Cancel so Enter is safe. */
export function ConfirmDialog({ title, message, confirmLabel = "Delete", busy = false, error, onConfirm, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-200 flex items-center justify-center p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="bg-white rounded-[2.5rem] p-8 w-full max-w-md border border-slate-100 shadow-2xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-red-50 text-red-500 flex items-center justify-center">
              <AlertCircle size={18} />
            </div>
            <h2 id="confirm-title" className="text-xl font-bold text-[#1B4332]">{title}</h2>
          </div>
          <button aria-label="Close" onClick={() => !busy && onCancel()}>
            <X className="text-slate-400" />
          </button>
        </div>
        <p className="text-sm text-slate-600 mb-6">{message}</p>
        {error && <p role="alert" className="text-sm text-red-600 mb-4">{error}</p>}
        <div className="flex gap-3">
          <button
            ref={cancelRef}
            onClick={onCancel}
            disabled={busy}
            className="flex-1 py-3 bg-slate-100 text-[#1B4332] rounded-2xl font-bold hover:bg-slate-200 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 py-3 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {busy ? <Loader2 className="animate-spin" size={16} /> : <Trash2 size={16} />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
