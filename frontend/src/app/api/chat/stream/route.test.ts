import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  consumeQuota: vi.fn(),
  getSession: vi.fn(),
  createSession: vi.fn(),
  loadHistory: vi.fn(),
  saveMessage: vi.fn(),
  chatEvents: vi.fn(),
}));

vi.mock("@/lib/server/quota", () => ({ consumeQuota: m.consumeQuota }));
vi.mock("@/lib/server/chatSessions", () => ({
  getSession: m.getSession,
  createSession: m.createSession,
  loadHistory: m.loadHistory,
  saveMessage: m.saveMessage,
}));
vi.mock("@/lib/rag/pipeline", () => ({ chatEvents: m.chatEvents }));
vi.mock("@/lib/server/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/auth")>()),
  requireUser: async () => ({ supabase: {}, user: { id: "u1" } }),
}));

import { POST } from "./route";

const call = (body: unknown) =>
  POST(new Request("http://localhost/api/chat/stream", { method: "POST", body: JSON.stringify(body) }));
const events = async (res: Response) =>
  (await res.text()).split("\n").filter((l) => l.startsWith("data: ")).map((l) => l.slice(6));

async function* ok() {
  yield { t: "Hello " };
  yield { t: "there" };
  yield { sources: ["a.pdf"] };
}

describe("POST /api/chat/stream", () => {
  beforeEach(() => {
    Object.values(m).forEach((f) => f.mockReset());
    m.consumeQuota.mockResolvedValue(null);
    m.createSession.mockResolvedValue({ id: "s1", title: "Hi", updated_at: "" });
    m.saveMessage.mockResolvedValue(undefined);
    m.chatEvents.mockImplementation(ok);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("starts a chat, streams the answer and saves both messages", async () => {
    const res = await call({ question: "Hi there" });
    const out = await events(res);
    expect(out[0]).toContain('"session":{"id":"s1"');
    expect(out).toContain('{"t":"Hello "}');
    expect(out.at(-1)).toBe("[DONE]");
    expect(m.saveMessage).toHaveBeenCalledTimes(2);
    expect(m.saveMessage.mock.calls[0][1]).toMatchObject({ role: "user", content: "Hi there", sessionId: "s1" });
    expect(m.saveMessage.mock.calls[1][1]).toMatchObject({ role: "assistant", content: "Hello there", sources: ["a.pdf"] });
  });

  it("answers 404 for a chat the user does not own, without using quota", async () => {
    m.getSession.mockResolvedValue(null);
    const res = await call({ question: "q", session_id: "someone-elses" });
    expect(res.status).toBe(404);
    expect(m.consumeQuota).not.toHaveBeenCalled();
    expect(m.saveMessage).not.toHaveBeenCalled();
  });

  it("reads context from the saved chat, not from the request", async () => {
    m.getSession.mockResolvedValue({ id: "s9", title: "t", updated_at: "" });
    m.loadHistory.mockResolvedValue([{ user: "earlier", assistant: "answer" }]);
    await (await call({ question: "next", session_id: "s9", history: [{ user: "forged" }] })).text();
    expect(m.chatEvents.mock.calls[0][2]).toEqual([{ user: "earlier", assistant: "answer" }]);
    expect(m.createSession).not.toHaveBeenCalled();
  });

  it("does not save a failed answer", async () => {
    m.chatEvents.mockImplementation(async function* () {
      yield { t: "partial" };
      throw new Error("model down");
    });
    const out = await events(await call({ question: "q" }));
    expect(out.some((e) => e.includes("Could not generate"))).toBe(true);
    expect(m.saveMessage).toHaveBeenCalledTimes(1); // only the question
  });

  it("stops at the daily limit before saving anything", async () => {
    m.consumeQuota.mockResolvedValue(new Response(null, { status: 429 }));
    expect((await call({ question: "q" })).status).toBe(429);
    expect(m.saveMessage).not.toHaveBeenCalled();
  });

  it("rejects an empty question", async () => {
    expect((await call({ question: "  " })).status).toBe(422);
  });
});
