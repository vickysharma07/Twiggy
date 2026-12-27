// Email/password sign-in issues a session directly. OTP flows are kept for later, switched off unless AUTH_OTP_ENABLED=true.
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tokens, users } from "@/db/schema";
import { DomainError } from "@/domain/errors";
import { decoy, peekChallenge, startChallenge, verifyChallenge } from "@/domain/otp-service";
import { normalizeEmail, normalizePhone } from "@/domain/otp";
import type { User } from "@/domain/service";
import { SESSION_TTL_MS, issueToken, normProfile, profileSchema, publicUser } from "./auth";
import { hit, sha } from "./ratelimit";

const requireOtp = () => {
  if (process.env.AUTH_OTP_ENABLED !== "true") throw new DomainError("COMING_SOON", "This feature is coming soon.");
};
const session = async (u: User) => ({ token: await issueToken(u.id, SESSION_TTL_MS), user: publicUser(u) });
const TAKEN = "An account with this email already exists. Please sign in.";

const DUMMY_HASH = bcrypt.hashSync("twiggy-timing-equaliser", 10); // compared when the account doesn't exist
const email = z.string({ message: "Enter your email" }).trim().max(200).email("Enter a valid email address").transform(normalizeEmail);
const password = z.string({ message: "Enter your password" }).min(8, "Password must be at least 8 characters").max(200);
const phone = z.string({ message: "Enter your mobile number" }).transform((v, ctx) => {
  const n = normalizePhone(v);
  if (!n) ctx.addIssue({ code: "custom", message: "Enter a valid mobile number with country code, e.g. +919876543210" });
  return n as string;
});
const byEmail = async (e: string) => (await db.select().from(users).where(eq(users.email, e)))[0];

export async function signup(body: unknown, ip: string) {
  const { email: e, password: pw, ...profile } = z.object({ email, password }).merge(profileSchema).parse(body);
  await hit(`signup:ip:${ip}`, 10, 3600);
  if (await byEmail(e)) throw new DomainError("CONFLICT", TAKEN); // never touches the existing account
  // emailVerifiedAt stays null until real verification exists
  const [u] = await db.insert(users).values({ email: e, passwordHash: await bcrypt.hash(pw, 10), ...normProfile(profile) })
    .onConflictDoNothing({ target: users.email }).returning();
  if (!u) throw new DomainError("CONFLICT", TAKEN);
  return session(u);
}

export async function login(body: unknown, ip: string) {
  const { email: e, password: pw } = z.object({ email, password: z.string({ message: "Enter your password" }).min(1, "Enter your password").max(200) }).parse(body);
  await hit(`login:ip:${ip}`, 30, 900, "Too many sign-in attempts. Please try again in a few minutes.");
  await hit(`login:acct:${sha(e)}`, 10, 900, "Too many sign-in attempts. Please try again in a few minutes.");
  const u = await byEmail(e);
  const ok = await bcrypt.compare(pw, u?.passwordHash ?? DUMMY_HASH);
  if (!u || !ok) throw new DomainError("INVALID_CREDENTIALS", "Incorrect email or password.");
  return session(u);
}

export async function startMobile(body: unknown, ip: string) {
  requireOtp();
  const { phone: p } = z.object({ phone }).parse(body);
  await hit(`mobile:ip:${ip}`, 20, 3600);
  return startChallenge({ purpose: "phone", channel: "sms", destination: p, ip }); // same path for new and existing numbers
}

export async function startForgot(body: unknown, ip: string) {
  requireOtp();
  const { email: e } = z.object({ email }).parse(body);
  await hit(`forgot:ip:${ip}`, 10, 3600);
  const u = await byEmail(e);
  return u ? startChallenge({ purpose: "reset", channel: "email", destination: e, userId: u.id, ip }) : decoy("email", e);
}

export async function startLink(user: User, body: unknown, ip: string) {
  requireOtp();
  const b = z.object({ channel: z.enum(["email", "sms"]), destination: z.string().max(200) }).parse(body);
  if (b.channel === "email") {
    const e = email.parse(b.destination);
    return startChallenge({ purpose: "add_email", channel: "email", destination: e, userId: user.id, payload: { email: e }, ip });
  }
  const p = phone.parse(b.destination);
  return startChallenge({ purpose: "add_phone", channel: "sms", destination: p, userId: user.id, payload: { phone: p }, ip });
}

export async function completeChallenge(body: unknown, caller: User | null, ip: string) {
  requireOtp();
  const b = z.object({ challengeId: z.string(), code: z.string(), newPassword: z.string().optional() }).parse(body);
  const peek = await peekChallenge(b.challengeId);
  if (peek?.purpose === "reset") password.parse(b.newPassword); // validate BEFORE the code is consumed
  if (peek && (peek.purpose === "add_email" || peek.purpose === "add_phone") && caller?.id !== peek.userId) throw new DomainError("UNAUTHORIZED", "Please sign in again to continue.");
  const ch = await verifyChallenge(b.challengeId, b.code, ip);
  const now = new Date();
  const userById = async () => { const [u] = await db.select().from(users).where(eq(users.id, ch.userId!)); if (!u) throw new DomainError("INVALID_CODE", "This account is no longer available."); return u; };

  switch (ch.purpose) {
    case "register": {
      const p = ch.payload as { passwordHash: string; profile: object };
      if (await byEmail(ch.destination)) throw new DomainError("INVALID_CODE", "This email can't be registered. Try signing in instead.");
      const [u] = await db.insert(users).values({ email: ch.destination, passwordHash: p.passwordHash, emailVerifiedAt: now, ...p.profile }).returning();
      return session(u);
    }
    case "login": {
      const u = await userById();
      const [v] = u.emailVerifiedAt ? [u] : await db.update(users).set({ emailVerifiedAt: now }).where(eq(users.id, u.id)).returning(); // receiving the code verifies the address
      return session(v);
    }
    case "phone": {
      let [u] = await db.select().from(users).where(eq(users.phone, ch.destination));
      if (!u) [u] = await db.insert(users).values({ phone: ch.destination, phoneVerifiedAt: now, passwordHash: await bcrypt.hash(randomBytes(24).toString("hex"), 4) }).returning();
      else if (!u.phoneVerifiedAt) [u] = await db.update(users).set({ phoneVerifiedAt: now }).where(eq(users.id, u.id)).returning();
      return session(u);
    }
    case "add_email": {
      const e = (ch.payload as { email: string }).email, other = await byEmail(e);
      if (other && other.id !== ch.userId) throw new DomainError("CONFLICT", "That email can't be added to this account.");
      const [u] = await db.update(users).set({ email: e, emailVerifiedAt: now }).where(eq(users.id, ch.userId!)).returning();
      return { user: publicUser(u) };
    }
    case "add_phone": {
      const p = (ch.payload as { phone: string }).phone;
      const [other] = await db.select({ id: users.id }).from(users).where(eq(users.phone, p));
      if (other && other.id !== ch.userId) throw new DomainError("CONFLICT", "That number can't be added to this account.");
      const [u] = await db.update(users).set({ phone: p, phoneVerifiedAt: now }).where(eq(users.id, ch.userId!)).returning();
      return { user: publicUser(u) };
    }
    case "reset": {
      const u = await userById();
      await db.update(users).set({ passwordHash: await bcrypt.hash(b.newPassword!, 10) }).where(eq(users.id, u.id));
      await db.delete(tokens).where(eq(tokens.userId, u.id)); // sign out everywhere
      return { reset: true };
    }
  }
  throw new DomainError("INVALID_CODE", "Unsupported request.");
}
