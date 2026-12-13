import { openai } from "@ai-sdk/openai";

/** OpenAI direct (OPENAI_API_KEY); gpt-4o-mini keeps cost to cents per day at the quotas below. */
export const ragConfig = {
  chatModel: openai(process.env.MEDSYNC_CHAT_MODEL || "gpt-4o-mini"),
  /** Small, fast model for the intent classifier, metadata filter and HyDE. */
  routerModel: openai(process.env.MEDSYNC_ROUTER_MODEL || "gpt-4o-mini"),
  /** Must produce 1536 dimensions to match report_chunks.embedding. */
  embeddingModel: openai.embedding("text-embedding-3-small"),
  temperature: 0,
  maxConversationalTokens: 400,
  maxMedicalRagTokens: 1200,
  faithfulnessDisabled: process.env.MEDSYNC_FAITHFULNESS_DISABLED === "true",
} as const;

/** Per-user daily limits (enforced by the consume_quota RPC). Kept low: signup is open, so total spend is limit x accounts. */
export const DAILY_LIMITS = { chat: 30, ingest: 5 } as const;

/**
 * Whole-app daily ceiling on AI calls (all users together), so open signup cannot drain the OpenAI key.
 * Roughly $5 to $15 a day at the defaults with gpt-4o-mini; raise with GLOBAL_DAILY_CHAT / GLOBAL_DAILY_INGEST.
 */
export const globalDailyLimit = (kind: "chat" | "ingest"): number => {
  const fromEnv = Number(kind === "chat" ? process.env.GLOBAL_DAILY_CHAT : process.env.GLOBAL_DAILY_INGEST);
  return Number.isInteger(fromEnv) && fromEnv > 0 ? fromEnv : kind === "chat" ? 2000 : 200;
};

export const ALLOWED_EXTENSIONS = [".png", ".jpg", ".jpeg", ".pdf"] as const;
