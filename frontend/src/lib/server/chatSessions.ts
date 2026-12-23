import type { SupabaseClient } from "@supabase/supabase-js";
import type { HistoryTurn } from "@/lib/rag/prompts";

/** Chats kept per user; creating one more drops the oldest, which bounds storage on the free tier. */
export const MAX_SESSIONS = 100;
/** Prior messages read back as model context (5 exchanges). */
const HISTORY_MESSAGES = 10;

export type SessionRow = { id: string; title: string; updated_at: string };
export type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: string[] | null;
  faithfulness: unknown | null;
  created_at: string;
};

/** Chat title from the first question: one line, at most 60 characters. */
export function titleFrom(question: string): string {
  const oneLine = question.replace(/\s+/g, " ").trim();
  if (!oneLine) return "New chat";
  return oneLine.length > 60 ? `${oneLine.slice(0, 59).trimEnd()}…` : oneLine;
}

/** Pairs oldest-first messages into question/answer turns; an unanswered question is kept without an answer. */
export function pairTurns(messages: Pick<MessageRow, "role" | "content">[]): HistoryTurn[] {
  const turns: HistoryTurn[] = [];
  for (const m of messages) {
    if (m.role === "user") turns.push({ user: m.content });
    else if (turns.length && turns[turns.length - 1].assistant === undefined) turns[turns.length - 1].assistant = m.content;
  }
  return turns;
}

export async function createSession(supabase: SupabaseClient, userId: string, question: string): Promise<SessionRow> {
  // Best effort: a failed or early prune only leaves an extra chat or so until the next one.
  const [{ data, error }, { data: old }] = await Promise.all([
    supabase
      .from("chat_sessions")
      .insert({ user_id: userId, title: titleFrom(question) })
      .select("id, title, updated_at")
      .single(),
    supabase
      .from("chat_sessions")
      .select("id")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .range(MAX_SESSIONS, MAX_SESSIONS + 49),
  ]);
  if (error || !data) throw new Error(`Could not create chat: ${error?.message}`);
  if (old?.length) await supabase.from("chat_sessions").delete().in("id", old.map((s) => s.id));
  return data;
}

/** The session if it exists and belongs to the caller (RLS hides others), else null. */
export async function getSession(supabase: SupabaseClient, id: string): Promise<SessionRow | null> {
  const { data, error } = await supabase.from("chat_sessions").select("id, title, updated_at").eq("id", id).maybeSingle();
  // 22P02 = the id is not a valid uuid; treat as not found.
  if (error && error.code !== "22P02") throw new Error(error.message);
  return data ?? null;
}

export async function loadHistory(supabase: SupabaseClient, sessionId: string): Promise<HistoryTurn[]> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("role, content")
    .eq("session_id", sessionId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_MESSAGES);
  // 22P02 = not a valid uuid; getSession, which runs alongside, reports it as not found.
  if (error && error.code !== "22P02") throw new Error(error.message);
  return pairTurns((data ?? []).reverse() as Pick<MessageRow, "role" | "content">[]);
}

export async function saveMessage(
  supabase: SupabaseClient,
  m: { sessionId: string; userId: string; role: "user" | "assistant"; content: string; sources?: string[]; faithfulness?: unknown }
): Promise<void> {
  const [{ error }] = await Promise.all([
    supabase.from("chat_messages").insert({
      session_id: m.sessionId,
      user_id: m.userId,
      role: m.role,
      content: m.content.slice(0, 20000),
      sources: m.sources?.length ? m.sources : null,
      faithfulness: m.faithfulness ?? null,
    }),
    // Bump the chat to the top of the list.
    supabase.from("chat_sessions").update({ updated_at: new Date().toISOString() }).eq("id", m.sessionId),
  ]);
  if (error) throw new Error(`Could not save message: ${error.message}`);
}
