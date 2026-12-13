"use client";
import { useState } from "react";
import { Check, MessageSquarePlus, Pencil, Trash2, X } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";

export type ChatSession = { id: string; title: string; updated_at: string };

type Props = {
  sessions: ChatSession[];
  loaded: boolean;
  activeId: string | null;
  disabled: boolean;
  onNew: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (session: ChatSession) => void;
};

/** Past chats with new / rename / delete. `disabled` freezes switching while an answer is streaming. */
export function SessionList({ sessions, loaded, activeId, disabled, onNew, onOpen, onRename, onDelete }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const commit = async (id: string) => {
    const title = draft.trim();
    setEditingId(null);
    if (title) await onRename(id, title);
  };

  return (
    <nav aria-label="Chats" className="flex h-full flex-col bg-white">
      <div className="p-3">
        <button
          type="button"
          onClick={onNew}
          disabled={disabled}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1B4332] px-4 py-3 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
        >
          <MessageSquarePlus size={16} /> New chat
        </button>
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {!loaded ? (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </>
        ) : sessions.length === 0 ? (
          <li className="px-3 py-6 text-center text-xs text-slate-400">Your conversations will appear here.</li>
        ) : (
          sessions.map((s) => (
            <li key={s.id}>
              {editingId === s.id ? (
                <div className="flex items-center gap-1 rounded-xl bg-slate-50 p-1">
                  <input
                    autoFocus
                    value={draft}
                    maxLength={120}
                    aria-label="Chat title"
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commit(s.id);
                      if (e.key === "Escape") setEditingId(null);
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-[#2D6A4F]"
                  />
                  <button aria-label="Save title" onClick={() => commit(s.id)} className="p-1 text-[#2D6A4F]"><Check size={16} /></button>
                  <button aria-label="Cancel rename" onClick={() => setEditingId(null)} className="p-1 text-slate-400"><X size={16} /></button>
                </div>
              ) : (
                <div className={`group flex items-center rounded-xl ${s.id === activeId ? "bg-[#1B4332]/10" : "hover:bg-slate-50"}`}>
                  <button
                    type="button"
                    onClick={() => onOpen(s.id)}
                    disabled={disabled}
                    aria-current={s.id === activeId ? "true" : undefined}
                    className="min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm font-medium text-[#1B4332] disabled:opacity-60"
                    title={s.title}
                  >
                    {s.title}
                  </button>
                  <button
                    aria-label={`Rename ${s.title}`}
                    onClick={() => { setDraft(s.title); setEditingId(s.id); }}
                    className="p-2.5 lg:p-1.5 text-slate-400 lg:opacity-0 hover:text-[#1B4332] focus:opacity-100 group-hover:opacity-100"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    aria-label={`Delete ${s.title}`}
                    onClick={() => onDelete(s)}
                    className="mr-1 p-2.5 lg:p-1.5 text-slate-400 lg:opacity-0 hover:text-red-500 focus:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </li>
          ))
        )}
      </ul>
    </nav>
  );
}
