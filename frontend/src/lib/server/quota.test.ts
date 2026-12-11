import { describe, expect, it, vi } from "vitest";
import { consumeQuota } from "./quota";

const client = (result: unknown) => ({ rpc: vi.fn().mockResolvedValue(result) }) as never;

describe("consumeQuota", () => {
  it("lets the call through while under the limit", async () => {
    expect(await consumeQuota(client({ data: [{ allowed: true }], error: null }), "chat")).toBeNull();
  });

  it("answers 429 once the limit is reached", async () => {
    const res = await consumeQuota(client({ data: [{ allowed: false }], error: null }), "ingest");
    expect(res?.status).toBe(429);
  });

  it("fails closed with 503 when the counter errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await consumeQuota(client({ data: null, error: { message: "down" } }), "chat");
    expect(res?.status).toBe(503);
  });
});
