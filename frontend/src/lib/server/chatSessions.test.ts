import { describe, expect, it } from "vitest";
import { pairTurns, titleFrom } from "./chatSessions";

describe("titleFrom", () => {
  it("collapses whitespace into one line", () => {
    expect(titleFrom("  what is\n my   uric acid? ")).toBe("what is my uric acid?");
  });
  it("cuts long questions at 60 characters with an ellipsis", () => {
    const t = titleFrom("a".repeat(200));
    expect(t.length).toBe(60);
    expect(t.endsWith("…")).toBe(true);
  });
  it("falls back for an empty question", () => {
    expect(titleFrom("   ")).toBe("New chat");
  });
});

describe("pairTurns", () => {
  it("pairs each question with the answer that follows", () => {
    expect(
      pairTurns([
        { role: "user", content: "q1" },
        { role: "assistant", content: "a1" },
        { role: "user", content: "q2" },
      ])
    ).toEqual([{ user: "q1", assistant: "a1" }, { user: "q2" }]);
  });
  it("ignores an answer with no question before it", () => {
    expect(pairTurns([{ role: "assistant", content: "orphan" }, { role: "user", content: "q" }])).toEqual([{ user: "q" }]);
  });
  it("keeps only the first answer for a question", () => {
    expect(
      pairTurns([
        { role: "user", content: "q" },
        { role: "assistant", content: "a" },
        { role: "assistant", content: "extra" },
      ])
    ).toEqual([{ user: "q", assistant: "a" }]);
  });
});
