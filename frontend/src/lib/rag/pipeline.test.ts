import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ complete: vi.fn(), embedQuery: vi.fn(), rpc: vi.fn() }));
vi.mock("./llm", () => ({ complete: m.complete, embedQuery: m.embedQuery }));
vi.mock("ai", () => ({
  streamText: () => ({
    textStream: (async function* () {
      yield "answer";
    })(),
  }),
}));

import { chatEvents } from "./pipeline";

const supabase = { rpc: m.rpc } as unknown as SupabaseClient;
const chunk = (filename: string) => ({ content: "text", metadata: { source: filename }, similarity: 1 });
const run = async (question: string, history: { user: string }[] = []) => {
  const out = [];
  for await (const e of chatEvents(supabase, question, history, true)) out.push(e);
  return out;
};
const route = (intent: string, filter = {}) => m.complete.mockResolvedValue(JSON.stringify({ intent, filter }));

describe("chatEvents", () => {
  beforeEach(() => {
    Object.values(m).forEach((f) => f.mockReset());
    m.embedQuery.mockResolvedValue([0.1]);
    m.rpc.mockResolvedValue({ data: [chunk("all.pdf")], error: null });
  });

  it("starts the search without waiting for the router", async () => {
    m.complete.mockReturnValue(new Promise(() => {}));
    await chatEvents(supabase, "What was my glucose?", [], true).next();
    expect(m.embedQuery).toHaveBeenCalledWith("What was my glucose?");
  });

  it("uses the filtered chunks when the filter matches", async () => {
    route("RETRIEVAL", { patient_name: "Asha" });
    m.rpc.mockImplementation(async (_: string, a: { p_filter: object }) => ({
      data: [chunk(Object.keys(a.p_filter).length ? "asha.pdf" : "all.pdf")],
      error: null,
    }));
    expect(JSON.stringify(await run("Asha's glucose?"))).toContain("asha.pdf");
  });

  it("falls back to all reports when the filter matches nothing", async () => {
    route("RETRIEVAL", { patient_name: "Misspelt" });
    m.rpc.mockImplementation(async (_: string, a: { p_filter: object }) => ({
      data: Object.keys(a.p_filter).length ? [] : [chunk("all.pdf")],
      error: null,
    }));
    expect(JSON.stringify(await run("Misspelt's glucose?"))).toContain("all.pdf");
  });

  it("searches a follow-up together with the question before it", async () => {
    route("RETRIEVAL");
    await run("And for how long?", [{ user: "What medication was I prescribed?" }]);
    expect(m.embedQuery).toHaveBeenCalledWith("What medication was I prescribed?\nAnd for how long?");
  });

  it("a failed search breaks report answers but not general ones", async () => {
    m.embedQuery.mockRejectedValue(new Error("down"));
    route("GENERAL_MEDICAL");
    expect(await run("What is anaemia?")).toContainEqual({ t: "answer" });
    route("RETRIEVAL");
    await expect(run("What was my glucose?")).rejects.toThrow("down");
  });
});
