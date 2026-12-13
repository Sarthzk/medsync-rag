import { NextResponse } from "next/server";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";
import { MAX_SESSIONS } from "@/lib/server/chatSessions";

export const dynamic = "force-dynamic";

/** The signed-in user's chats, most recently active first. Chats are created by their first message. */
export async function GET(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const { data, error } = await ctx.supabase
    .from("chat_sessions")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(MAX_SESSIONS);
  if (error) {
    console.error("list chats failed:", error.message);
    return jsonError(500, "Could not load your chats.");
  }
  return NextResponse.json({ sessions: data });
}
