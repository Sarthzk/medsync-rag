import { isErrorResponse, jsonError, requireUser } from "@/lib/server/auth";
import { chatBodySchema } from "@/lib/server/chatRequest";
import { createSession, getSession, loadHistory, saveMessage } from "@/lib/server/chatSessions";
import { consumeQuota } from "@/lib/server/quota";
import { chatEvents } from "@/lib/rag/pipeline";

export const dynamic = "force-dynamic";
// The stream stays open while the answer is generated.
export const maxDuration = 300;

const sse = (payload: unknown) =>
  `data: ${typeof payload === "string" ? payload : JSON.stringify(payload)}\n\n`;

/** Events: {session}, {status}, {t}, {sources}, {faithfulness}, {error}, then [DONE]. Saves the exchange to the chat. */
export async function POST(request: Request) {
  const ctx = await requireUser(request);
  if (isErrorResponse(ctx)) return ctx;

  const parsed = chatBodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(422, "Invalid chat request.");
  const { question, skip_faithfulness } = parsed.data;
  const { supabase, user } = ctx;
  if (!question.trim()) return jsonError(422, "Please ask a question.");

  // Existing chat: the server reads context from what it saved, not from what the browser sends.
  let session: Awaited<ReturnType<typeof getSession>> = null;
  let history: Awaited<ReturnType<typeof loadHistory>> | undefined;
  try {
    if (parsed.data.session_id) {
      [session, history] = await Promise.all([
        getSession(supabase, parsed.data.session_id),
        loadHistory(supabase, parsed.data.session_id),
      ]);
      if (!session) return jsonError(404, "Chat not found.");
    }
  } catch (e) {
    console.error("chat session lookup failed:", e);
    return jsonError(500, "Could not load this chat. Please try again.");
  }

  const blocked = await consumeQuota(supabase, "chat");
  if (blocked) return blocked;

  // Start answering while the question is being saved.
  const events = chatEvents(supabase, question, history ?? [], skip_faithfulness);
  const firstEvent = events.next();
  firstEvent.catch(() => {}); // Reported in the stream below.

  let sessionInfo: { id: string; title: string; created: boolean };
  try {
    const created = !session;
    session ??= await createSession(supabase, user.id, question);
    await saveMessage(supabase, { sessionId: session.id, userId: user.id, role: "user", content: question });
    sessionInfo = { id: session.id, title: session.title, created };
  } catch (e) {
    console.error("could not save the question:", e);
    return jsonError(500, "Could not save your message. Please try again.");
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // After the browser disconnects enqueue throws; keep going so the answer is still saved.
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(sse(payload)));
        } catch {}
      };
      let answer = "";
      let sources: string[] = [];
      let faithfulness: unknown;
      let failed = false;
      send({ session: sessionInfo });
      try {
        for (let next = await firstEvent; !next.done; next = await events.next()) {
          const event = next.value;
          if ("t" in event) answer += event.t;
          else if ("sources" in event) sources = event.sources;
          else if ("faithfulness" in event) faithfulness = event.faithfulness;
          send(event);
        }
      } catch (e) {
        failed = true;
        console.error("chat stream failed:", e);
        send({ error: "Could not generate an answer. Please try again." });
      }
      if (answer.trim() && !failed) {
        try {
          await saveMessage(supabase, { sessionId: sessionInfo.id, userId: user.id, role: "assistant", content: answer, sources, faithfulness });
        } catch (e) {
          console.error("could not save the answer:", e);
        }
      }
      send("[DONE]");
      try {
        controller.close();
      } catch {}
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
