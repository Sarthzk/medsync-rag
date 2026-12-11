import { createHmac, timingSafeEqual } from "node:crypto";

const sign = (userId: string, secret: string) => createHmac("sha256", secret).update(`unsub:${userId}`).digest("hex");

/** Token for the one-click email opt-out link. Tied to the user id and the server secret, so it cannot be guessed. */
export const unsubscribeToken = (userId: string, secret: string) => sign(userId, secret);

export function verifyUnsubscribeToken(userId: string, token: string, secret: string): boolean {
  const expected = Buffer.from(sign(userId, secret));
  const given = Buffer.from(token ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
