import { streamText } from "ai";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ragConfig } from "./config";
import { FAITHFULNESS_SYSTEM_PROMPT, failedVerdict, parseVerdict, type FaithfulnessVerdict } from "./faithfulness";
import { isPureGreeting } from "./intent";
import { complete, embedQuery } from "./llm";
import { parseRoute, ROUTER_SYSTEM_PROMPT, type Route } from "./router";
import {
  conversationalPrompt,
  extractSources,
  formatContext,
  generalMedicalPrompt,
  historyToText,
  medicalRagPrompt,
  NO_REPORT_CONTENT_MESSAGE,
  type HistoryTurn,
  type Prompt,
  type RetrievedChunk,
} from "./prompts";

/** Server-sent events of a chat answer, in the order the client already understands. */
export type ChatEvent =
  | { t: string }
  | { status: string }
  | { sources: string[] }
  | { faithfulness: FaithfulnessVerdict };

const historyBlock = (history: HistoryTurn[]) => `Conversation history:\n${historyToText(history) || "[none]"}\n\n`;

/** One small-model call decides the intent and, for report questions, the metadata filter and HyDE text. */
async function routeQuestion(question: string, history: HistoryTurn[]): Promise<Route> {
  try {
    const raw = await complete({
      model: ragConfig.routerModel,
      system: ROUTER_SYSTEM_PROMPT,
      prompt: `${historyBlock(history)}Current user query:\n${question.trim()}`,
      maxOutputTokens: 350,
    });
    return parseRoute(raw);
  } catch (e) {
    // Retrieval is the safe default: it grounds answers in the user's own reports.
    console.warn("routing failed; defaulting to RETRIEVAL:", e);
    return { intent: "RETRIEVAL", filter: null, hyde: "" };
  }
}

async function matchChunks(
  supabase: SupabaseClient,
  embedding: number[],
  filter: Record<string, string> | null
): Promise<RetrievedChunk[]> {
  const { data, error } = await supabase.rpc("match_report_chunks", {
    query_embedding: embedding,
    match_count: 5,
    p_filter: filter ?? {},
  });
  if (error) throw new Error(`Retrieval failed: ${error.message}`);
  return (data ?? []) as RetrievedChunk[];
}

async function retrieve(supabase: SupabaseClient, route: Route, question: string): Promise<RetrievedChunk[]> {
  // HyDE: embed a plausible report excerpt instead of the question; fall back to the question itself.
  const embedding = await embedQuery(route.hyde || question);
  const chunks = await matchChunks(supabase, embedding, route.filter);
  if (!chunks.length && route.filter) {
    // An over-specific filter (a name spelled differently) should not hide everything.
    return matchChunks(supabase, embedding, null);
  }
  return chunks;
}

async function verifyFaithfulness(question: string, context: string, answer: string) {
  if (!answer.trim()) return null;
  try {
    const raw = await complete({
      model: ragConfig.chatModel,
      system: FAITHFULNESS_SYSTEM_PROMPT,
      prompt:
        `USER QUESTION:\n${question.trim().slice(0, 4000)}\n\n` +
        `RETRIEVED CONTEXT:\n${context.slice(0, 14000)}\n\nASSISTANT ANSWER:\n${answer.trim()}`,
      maxOutputTokens: 900,
    });
    return parseVerdict(raw);
  } catch (e) {
    console.warn("faithfulness verification failed:", e);
    return failedVerdict("Verifier error");
  }
}

async function* streamAnswer(prompt: Prompt, maxOutputTokens: number): AsyncGenerator<string> {
  const result = streamText({
    model: ragConfig.chatModel,
    system: prompt.system,
    prompt: prompt.prompt,
    temperature: ragConfig.temperature,
    maxOutputTokens,
  });
  for await (const delta of result.textStream) {
    if (delta) yield delta;
  }
}

/**
 * Routes a question to a conversational, general-medical or report-grounded answer and streams
 * the result. A single router call picks the path (and the filter and HyDE text for report questions).
 */
export async function* chatEvents(
  supabase: SupabaseClient,
  question: string,
  history: HistoryTurn[],
  skipFaithfulness: boolean
): AsyncGenerator<ChatEvent> {
  if (!question.trim()) {
    yield { t: "Please ask a question." };
    return;
  }

  // A bare greeting needs no router call and no retrieval.
  if (isPureGreeting(question)) {
    for await (const t of streamAnswer(conversationalPrompt(question, history), ragConfig.maxConversationalTokens)) yield { t };
    return;
  }

  yield { status: "Understanding your question" };
  const route = await routeQuestion(question, history);

  if (route.intent !== "RETRIEVAL") {
    const prompt =
      route.intent === "CONVERSATIONAL"
        ? conversationalPrompt(question, history)
        : generalMedicalPrompt(question, history);
    for await (const t of streamAnswer(prompt, ragConfig.maxConversationalTokens)) yield { t };
    return;
  }

  yield { status: "Searching your reports" };
  const chunks = await retrieve(supabase, route, question);
  if (!chunks.length) {
    yield { t: NO_REPORT_CONTENT_MESSAGE };
    return;
  }
  yield { sources: extractSources(chunks) };

  let answer = "";
  for await (const t of streamAnswer(medicalRagPrompt(question, chunks, history), ragConfig.maxMedicalRagTokens)) {
    answer += t;
    yield { t };
  }

  if (skipFaithfulness || ragConfig.faithfulnessDisabled) return;
  const verdict = await verifyFaithfulness(question, formatContext(chunks), answer);
  if (verdict) yield { faithfulness: verdict };
}
