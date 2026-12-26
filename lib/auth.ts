import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tokens, users } from "@/db/schema";
import { DomainError } from "@/domain/errors";
import type { User } from "@/domain/service";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export const profileSchema = z.object({
  name: z.string().max(100),
  address: z.string().max(300),
  city: z.string().max(60),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  diet: z.enum(["veg", "nonveg", "jain", "eggetarian"], { message: "Choose a diet" }),
  allergens: z.array(z.string().max(40)).max(20),
  budget: z.number({ message: "Budget must be a number" }).int().min(1, "Budget must be at least ₹1").max(100000),
}).partial();

export const normProfile = (p: z.infer<typeof profileSchema>) => ({
  ...p, ...(p.allergens ? { allergens: p.allergens.map((a) => a.toLowerCase().trim()).filter(Boolean) } : {}),
});

export const publicUser = ({ passwordHash, ...u }: User) => ({ ...u, emailVerified: !!u.emailVerifiedAt, phoneVerified: !!u.phoneVerifiedAt });

/** ttlMs omitted = non-expiring (test tokens). OTP-verified sessions pass SESSION_TTL_MS. */
export async function issueToken(userId: string, ttlMs?: number) {
  const raw = "tw_" + randomBytes(24).toString("hex");
  await db.insert(tokens).values({ hash: sha(raw), userId, expiresAt: ttlMs ? new Date(Date.now() + ttlMs) : null });
  return raw;
}

const bearer = (req: Request) => /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();

export async function userFromRequest(req: Request): Promise<User> {
  const raw = bearer(req);
  if (!raw) throw new DomainError("UNAUTHORIZED", "Missing bearer token");
  const rows = await db.select({ u: users }).from(tokens).innerJoin(users, eq(tokens.userId, users.id))
    .where(and(eq(tokens.hash, sha(raw)), or(isNull(tokens.expiresAt), gt(tokens.expiresAt, new Date()))));
  if (!rows[0]) throw new DomainError("UNAUTHORIZED", "Invalid or expired session");
  return rows[0].u;
}
export const optionalUser = (req: Request) => (bearer(req) ? userFromRequest(req) : Promise.resolve(null));

export async function logout(req: Request) {
  const raw = bearer(req);
  if (raw) await db.delete(tokens).where(eq(tokens.hash, sha(raw)));
  return { ok: true };
}

export async function updateProfile(user: User, body: unknown) {
  const p = normProfile(profileSchema.parse(body));
  if (!Object.keys(p).length) return publicUser(user);
  const [u] = await db.update(users).set(p).where(eq(users.id, user.id)).returning();
  return publicUser(u);
}

/** POST /api/eval/token: fresh user per call (marked verified; never receives mail), non-expiring bearer token. */
export async function createEvalUser(body: unknown) {
  const p = normProfile(profileSchema.parse(body ?? {}));
  const id = randomBytes(8).toString("hex");
  const [u] = await db.insert(users).values({
    email: `eval-${id}@eval.twiggy.local`, emailVerifiedAt: new Date(), passwordHash: await bcrypt.hash(randomBytes(16).toString("hex"), 4), ...p,
  }).returning();
  return { token: await issueToken(u.id) };
}
