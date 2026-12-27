// DB-backed OTP challenges. Email OTPs are generated + HMAC-stored here; SMS OTPs are managed by Twilio Verify.
import { randomUUID } from "crypto";
import { and, eq, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { DomainError } from "./errors";
import { MAX_ATTEMPTS, OTP_TTL_MS, RESEND_COOLDOWN_S, cooldownLeft, genCode, hashCode, maskEmail, maskPhone, safeEqualHex, stateError } from "./otp";
import { hit, sha } from "@/lib/ratelimit";
import { devBypass, sendEmail, smsCheck, smsStart } from "@/lib/providers";
import { otpEmail } from "@/lib/emailTemplates";

export type Purpose = "login" | "register" | "phone" | "add_email" | "add_phone" | "reset";
export type Challenge = typeof t.otpChallenges.$inferSelect;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTION: Record<Purpose, string> = { login: "sign in to twiggy", register: "finish creating your twiggy account", phone: "sign in to twiggy", add_email: "verify your email on twiggy", add_phone: "verify your mobile number on twiggy", reset: "reset your twiggy password" };

function secret() {
  const s = process.env.AUTH_OTP_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV !== "production") return "dev-only-otp-secret";
  console.error("[otp] AUTH_OTP_SECRET is not set");
  throw new DomainError("DELIVERY_FAILED", "Sign-in is temporarily unavailable. Please try again later.");
}

export const info = (channel: string, destination: string, challengeId: string) => ({
  challengeId, channel,
  destination: channel === "email" ? maskEmail(destination) : maskPhone(destination),
  expiresInSec: OTP_TTL_MS / 1000, resendAfterSec: RESEND_COOLDOWN_S,
  otpComingSoon: devBypass(),
});
/** Same response shape for unknown accounts: nothing reveals whether an account exists. */
export const decoy = (channel: "email" | "sms", destination: string) => info(channel, destination, randomUUID());

async function deliver(ch: { id: string; channel: string; destination: string; purpose: Purpose }, code?: string) {
  if (devBypass()) return;
  if (ch.channel === "email") { const m = otpEmail(code!, ACTION[ch.purpose]); await sendEmail({ to: ch.destination, ...m }); }
  else await smsStart(ch.destination);
}

export async function startChallenge(a: { purpose: Purpose; channel: "email" | "sms"; destination: string; userId?: string; payload?: Record<string, unknown>; ip: string }) {
  await hit(`otp:send:dest:${sha(a.destination)}`, 5, 3600, "Too many codes requested for this address. Please try again later.");
  await hit(`otp:send:ip:${a.ip}`, 20, 3600);
  await db.update(t.otpChallenges).set({ consumedAt: new Date() })
    .where(and(eq(t.otpChallenges.purpose, a.purpose), eq(t.otpChallenges.destination, a.destination), isNull(t.otpChallenges.consumedAt))); // invalidate older codes
  const id = randomUUID(), now = new Date();
  const code = a.channel === "email" ? genCode() : undefined;
  await db.insert(t.otpChallenges).values({
    id, purpose: a.purpose, channel: a.channel, destination: a.destination, userId: a.userId ?? null,
    codeHash: code ? hashCode(secret(), id, code) : null, payload: a.payload ?? null,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS), lastSentAt: now, ip: a.ip,
  });
  try { await deliver({ id, channel: a.channel, destination: a.destination, purpose: a.purpose }, code); }
  catch (e) { await db.update(t.otpChallenges).set({ consumedAt: new Date() }).where(eq(t.otpChallenges.id, id)); throw e; }
  return info(a.channel, a.destination, id);
}

const load = async (id: string) => (UUID.test(id ?? "") ? (await db.select().from(t.otpChallenges).where(eq(t.otpChallenges.id, id)))[0] : undefined);
export async function peekChallenge(id: string) {
  const c = await load(id);
  return c && !c.consumedAt ? { purpose: c.purpose as Purpose, userId: c.userId } : null;
}

export async function resendChallenge(id: string, ip: string) {
  await hit(`otp:resend:ip:${ip}`, 20, 3600);
  const ch = await load(id);
  if (!ch || ch.consumedAt) throw new DomainError("INVALID_CODE", "This code request is no longer valid. Please start again.");
  if (ch.attempts >= MAX_ATTEMPTS) throw new DomainError("TOO_MANY_ATTEMPTS", "Too many incorrect attempts. Please start again.");
  const left = cooldownLeft(ch);
  if (left > 0) throw new DomainError("RESEND_COOLDOWN", `Please wait ${left}s before requesting another code.`, { retryAfter: left });
  await hit(`otp:send:dest:${sha(ch.destination)}`, 5, 3600, "Too many codes requested for this address. Please try again later.");
  const now = new Date(), code = ch.channel === "email" ? genCode() : undefined;
  await db.update(t.otpChallenges).set({ codeHash: code ? hashCode(secret(), ch.id, code) : null, expiresAt: new Date(now.getTime() + OTP_TTL_MS), lastSentAt: now })
    .where(eq(t.otpChallenges.id, ch.id)); // the previous code stops working immediately
  await deliver({ id: ch.id, channel: ch.channel, destination: ch.destination, purpose: ch.purpose as Purpose }, code);
  return info(ch.channel, ch.destination, ch.id);
}

/** Verifies a code (single use, max 5 attempts, 5 min expiry) and returns the consumed challenge. */
export async function verifyChallenge(id: string, code: string, ip: string): Promise<Challenge> {
  await hit(`otp:verify:ip:${ip}`, 30, 900, "Too many verification attempts. Please try again later.");
  if (!/^\d{6}$/.test(code ?? "")) throw new DomainError("INVALID_CODE", "Enter the 6-digit code.");
  const ch = await load(id);
  if (!ch) throw new DomainError("INVALID_CODE", "That code isn't valid. Request a new one.");
  const err = stateError(ch);
  if (err === "USED") throw new DomainError("INVALID_CODE", "This code was already used or replaced. Request a new one.");
  if (err === "LOCKED") throw new DomainError("TOO_MANY_ATTEMPTS", "Too many incorrect attempts. Please start again.");
  if (err === "EXPIRED") throw new DomainError("CODE_EXPIRED", "This code has expired. Request a new one.");
  const [upd] = await db.update(t.otpChallenges).set({ attempts: sql`${t.otpChallenges.attempts} + 1` })
    .where(and(eq(t.otpChallenges.id, id), isNull(t.otpChallenges.consumedAt), lt(t.otpChallenges.attempts, MAX_ATTEMPTS))).returning({ attempts: t.otpChallenges.attempts });
  if (!upd) throw new DomainError("TOO_MANY_ATTEMPTS", "Too many incorrect attempts. Please start again.");
  const ok = devBypass() ? code === "000000"
    : ch.channel === "email" ? !!ch.codeHash && safeEqualHex(ch.codeHash, hashCode(secret(), ch.id, code))
    : await smsCheck(ch.destination, code);
  if (!ok) {
    const left = MAX_ATTEMPTS - upd.attempts;
    throw new DomainError("INVALID_CODE", left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many incorrect attempts. Please start again.", { attemptsLeft: left });
  }
  const [claimed] = await db.update(t.otpChallenges).set({ consumedAt: new Date() }).where(and(eq(t.otpChallenges.id, id), isNull(t.otpChallenges.consumedAt))).returning();
  if (!claimed) throw new DomainError("INVALID_CODE", "This code was already used. Request a new one.");
  return claimed;
}
