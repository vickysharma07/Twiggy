// Pure OTP helpers (no I/O) so the rules are unit-testable.
import { createHmac, randomInt, timingSafeEqual } from "crypto";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const RESEND_COOLDOWN_S = 60;
export const MAX_ATTEMPTS = 5;

export const genCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0"); // CSPRNG
export const hashCode = (secret: string, challengeId: string, code: string) =>
  createHmac("sha256", secret).update(`${challengeId}:${code}`).digest("hex");
export function safeEqualHex(a: string, b: string) {
  const x = Buffer.from(a, "hex"), y = Buffer.from(b, "hex");
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
}

export const normalizeEmail = (e: string) => e.trim().toLowerCase();
/** E.164 only: "+" country code + number, 8-15 digits. Spaces, dashes and brackets are ignored. */
export function normalizePhone(p: string): string | null {
  const s = (p ?? "").replace(/[\s\-().]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}
export const maskEmail = (e: string) => { const [u, d] = e.split("@"); return `${u.slice(0, 2)}${"*".repeat(Math.max(1, u.length - 2))}@${d}`; };
export const maskPhone = (p: string) => `${p.slice(0, 3)}${"*".repeat(Math.max(2, p.length - 6))}${p.slice(-3)}`;

export interface ChallengeState { attempts: number; expiresAt: Date; consumedAt: Date | null; lastSentAt: Date }
export function stateError(c: ChallengeState, now = Date.now()): "USED" | "LOCKED" | "EXPIRED" | null {
  if (c.consumedAt) return "USED";
  if (c.attempts >= MAX_ATTEMPTS) return "LOCKED";
  if (c.expiresAt.getTime() < now) return "EXPIRED";
  return null;
}
export const cooldownLeft = (c: { lastSentAt: Date }, now = Date.now()) =>
  Math.max(0, Math.ceil(RESEND_COOLDOWN_S - (now - c.lastSentAt.getTime()) / 1000));
