import { NextResponse } from "next/server";
import { z } from "zod";
import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";
import { getSession } from "@/lib/server/chatSessions";

export const dynamic = "force-dynamic";

// shortcut: returns the latest 200 messages, no paging, when a chat can outgrow that add a cursor.
const MESSAGE_LIMIT = 200;

type Params = { params: Promise<{ id: string }> };

/** One chat with its messages, oldest first. */
export async function GET(request: Request, { params }: Params) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const { id } = await params;
  try {
    const session = await getSession(ctx.supabase, id);
    if (!session) return jsonError(404, "Chat not found.");
    const { data, error } = await ctx.supabase
      .from("chat_messages")
      .select("id, role, content, sources, faithfulness, created_at")
      .eq("session_id", id)
      .order("created_at", { ascending: false })
      .limit(MESSAGE_LIMIT);
    if (error) throw new Error(error.message);
    return NextResponse.json({ session, messages: (data ?? []).reverse() });
  } catch (e) {
    console.error("load chat failed:", e);
    return jsonError(500, "Could not load this chat.");
  }
}

const renameSchema = z.object({ title: z.string().trim().min(1).max(120) });

export async function PATCH(request: Request, { params }: Params) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const { id } = await params;
  const parsed = renameSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(422, "Enter a title of 1 to 120 characters.");
  const { data, error } = await ctx.supabase
    .from("chat_sessions")
    .update({ title: parsed.data.title })
    .eq("id", id)
    .select("id, title, updated_at")
    .maybeSingle();
  if (error && error.code !== "22P02") {
    console.error("rename chat failed:", error.message);
    return jsonError(500, "Could not rename this chat.");
  }
  if (!data) return jsonError(404, "Chat not found.");
  return NextResponse.json(data);
}

/** Deletes the chat; its messages cascade. */
export async function DELETE(request: Request, { params }: Params) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;
  const { id } = await params;
  const { error } = await ctx.supabase.from("chat_sessions").delete().eq("id", id);
  if (error && error.code !== "22P02") {
    console.error("delete chat failed:", error.message);
    return jsonError(500, "Could not delete this chat.");
  }
  return NextResponse.json({ ok: true });
}
