import { beforeEach, describe, expect, it, vi } from "vitest";

const { afterMock, consumeQuota } = vi.hoisted(() => ({ afterMock: vi.fn(), consumeQuota: vi.fn() }));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: afterMock }));

vi.mock("@/lib/server/quota", () => ({ consumeQuota }));
vi.mock("@/lib/server/ingest", () => ({ processReport: vi.fn() }));
vi.mock("@/lib/server/userClient", () => ({ createClientForToken: () => ({}) }));

// Every query-builder call returns the same chain; maybeSingle()/single() pop the next scripted result.
const results: unknown[] = [];
const chain: Record<string, unknown> = {};
for (const m of ["from", "select", "eq", "update", "insert"]) chain[m] = () => chain;
chain.maybeSingle = chain.single = async () => results.shift();
const supabase = { ...chain, auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) } };
vi.mock("@/lib/server/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/auth")>()),
  requireUser: async () => ({ supabase, user: { id: "u1" } }),
}));

import { POST } from "./route";

const call = () =>
  POST(
    new Request("http://localhost/api/reports/ingest", {
      method: "POST",
      body: JSON.stringify({ storage_path: "u1/1-blood.pdf", filename: "blood.pdf" }),
    })
  );
const row = (status: string) => ({ data: { id: "r1", filename: "blood.pdf", storage_path: "u1/1-blood.pdf", status }, error: null });

describe("POST /api/reports/ingest", () => {
  beforeEach(() => {
    results.length = 0;
    afterMock.mockReset();
    consumeQuota.mockReset().mockResolvedValue(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns an already ready report without using quota or reprocessing", async () => {
    results.push(row("ready"));
    const res = await call();
    expect(res.status).toBe(200);
    expect(consumeQuota).not.toHaveBeenCalled();
    expect(afterMock).not.toHaveBeenCalled();
  });

  it("retries a failed report once and starts the background run", async () => {
    results.push(row("failed"), row("processing"));
    const res = await call();
    expect(res.status).toBe(202);
    expect(consumeQuota).toHaveBeenCalledTimes(1);
    expect(afterMock).toHaveBeenCalledTimes(1);
  });

  it("hands back the winner when a simultaneous request inserted first", async () => {
    results.push({ data: null, error: null }, { data: null, error: { code: "23505" } }, row("processing"));
    const res = await call();
    expect(res.status).toBe(202);
    expect((await res.json()).report_id).toBe("r1");
    expect(afterMock).not.toHaveBeenCalled();
  });

  it("refuses without starting work when the daily limit is hit", async () => {
    results.push({ data: null, error: null });
    consumeQuota.mockResolvedValue(new Response(null, { status: 429 }));
    expect((await call()).status).toBe(429);
    expect(afterMock).not.toHaveBeenCalled();
  });
});
