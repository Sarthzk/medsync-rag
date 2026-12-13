import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("./admin", () => ({ createAdminClient: () => admin }));
import { consumeQuota } from "./quota";

const client = (result: unknown) => ({ rpc: vi.fn().mockResolvedValue(result) }) as never;

describe("consumeQuota", () => {
  beforeEach(() => admin.rpc.mockReset().mockResolvedValue({ data: true, error: null }));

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

  it("answers 503 'busy today' when the whole app is over its daily budget, without blaming the user", async () => {
    admin.rpc.mockResolvedValue({ data: false, error: null });
    const res = await consumeQuota(client({ data: [{ allowed: true }], error: null }), "chat");
    expect(res?.status).toBe(503);
    expect((await res!.json()).error).toMatch(/very busy/);
  });

  it("fails closed when the shared counter errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    admin.rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect((await consumeQuota(client({ data: [{ allowed: true }], error: null }), "ingest"))?.status).toBe(503);
  });

  it("does not touch the shared budget when the user is already over their own limit", async () => {
    await consumeQuota(client({ data: [{ allowed: false }], error: null }), "chat");
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it("asks for the right counter and limit", async () => {
    await consumeQuota(client({ data: [{ allowed: true }], error: null }), "ingest");
    expect(admin.rpc).toHaveBeenCalledWith("consume_global_quota", { p_kind: "ingest", p_limit: 200 });
  });
});
