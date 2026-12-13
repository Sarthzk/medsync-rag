import { describe, expect, it } from "vitest";
import { unsubscribeToken, verifyUnsubscribeToken } from "./unsubscribeToken";

describe("unsubscribe token", () => {
  const t = unsubscribeToken("user-1", "s3cret");
  it("accepts its own token", () => expect(verifyUnsubscribeToken("user-1", t, "s3cret")).toBe(true));
  it("rejects another user, another secret, and junk", () => {
    expect(verifyUnsubscribeToken("user-2", t, "s3cret")).toBe(false);
    expect(verifyUnsubscribeToken("user-1", t, "other")).toBe(false);
    expect(verifyUnsubscribeToken("user-1", "", "s3cret")).toBe(false);
    expect(verifyUnsubscribeToken("user-1", "zz", "s3cret")).toBe(false);
  });
});
