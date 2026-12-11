import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  due: [] as unknown[],
  subs: [] as unknown[],
  emailCount: 0,
  deletes: [] as string[],
  updates: [] as unknown[],
  sendPush: vi.fn(),
  sendEmail: vi.fn(),
  pushConfigured: vi.fn(),
  emailConfigured: vi.fn(),
}));

vi.mock("@/lib/server/notify", () => ({
  sendPush: m.sendPush,
  sendEmail: m.sendEmail,
  pushConfigured: m.pushConfigured,
  emailConfigured: m.emailConfigured,
}));
vi.mock("@/lib/server/admin", () => ({
  createAdminClient: () => ({
    rpc: async () => ({ data: m.due, error: null }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: "a@example.com" } } }) } },
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      q.select = (_c?: string, opts?: { head?: boolean }) =>
        opts?.head ? { eq: () => ({ gte: async () => ({ count: m.emailCount }) }) } : q;
      q.eq = () => (table === "push_subscriptions" ? Promise.resolve({ data: m.subs }) : q);
      q.delete = () => ({ eq: async (_c: string, id: string) => { m.deletes.push(id); return {}; } });
      q.update = (v: unknown) => ({ eq: () => ({ eq: async () => { m.updates.push(v); return {}; } }) });
      return q;
    },
  }),
}));

import { POST } from "./route";

const call = (token = "Bearer topsecret") => POST(new Request("http://x/api/cron/reminders", { method: "POST", headers: { authorization: token } }));
const slot = { reminder_id: "r1", user_id: "u1", medication_name: "Metformin", scheduled_for: "2026-12-13T02:30:00Z", email_reminders: true };

describe("POST /api/cron/reminders", () => {
  beforeEach(() => {
    vi.stubEnv("CRON_SECRET", "topsecret");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com");
    Object.assign(m, { due: [slot], subs: [{ id: "s1", endpoint: "e", p256dh: "p", auth: "a" }], emailCount: 0, deletes: [], updates: [] });
    m.sendPush.mockReset().mockResolvedValue("sent");
    m.sendEmail.mockReset().mockResolvedValue(true);
    m.pushConfigured.mockReturnValue(true);
    m.emailConfigured.mockReturnValue(true);
  });

  it("rejects a missing or wrong secret", async () => {
    expect((await call("")).status).toBe(401);
    expect((await call("Bearer nope")).status).toBe(401);
  });

  it("sends a push and no email when a device accepts it", async () => {
    const body = await (await call()).json();
    expect(body).toMatchObject({ claimed: 1, push: 1, email: 0 });
    expect(m.sendEmail).not.toHaveBeenCalled();
    expect(m.updates).toEqual([{ channel: "push" }]);
  });

  it("drops a subscription the browser has expired, then falls back to email with an opt-out link", async () => {
    m.sendPush.mockResolvedValue("gone");
    const body = await (await call()).json();
    expect(m.deletes).toEqual(["s1"]);
    expect(body).toMatchObject({ push: 0, email: 1 });
    const html = m.sendEmail.mock.calls[0][2] as string;
    expect(html).toContain("https://app.example.com/api/reminders/unsubscribe?u=u1&t=");
  });

  it("does not email a user who opted out, or once the daily cap is reached", async () => {
    m.sendPush.mockResolvedValue("failed");
    m.due = [{ ...slot, email_reminders: false }];
    expect(await (await call()).json()).toMatchObject({ none: 1, email: 0 });
    m.due = [slot];
    m.emailCount = 250;
    expect(await (await call()).json()).toMatchObject({ none: 1, email: 0 });
  });

  it("escapes the medicine name in the email", async () => {
    m.sendPush.mockResolvedValue("gone");
    m.due = [{ ...slot, medication_name: "<b>x</b>" }];
    await call();
    expect(m.sendEmail.mock.calls[0][2]).not.toContain("<b>x</b>");
  });
});
