import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tokens, users } from "@/db/schema";
import { DomainError } from "@/domain/errors";
import type { User } from "@/domain/service";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const profileSchema = z.object({
  name: z.string().max(100),
  address: z.string().max(300),
  city: z.string().max(60),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  diet: z.enum(["veg", "nonveg", "jain", "eggetarian"]),
  allergens: z.array(z.string().max(40)).max(20),
  budget: z.number().int().min(1).max(100000),
}).partial();

const normProfile = (p: z.infer<typeof profileSchema>) => ({
  ...p, ...(p.allergens ? { allergens: p.allergens.map((a) => a.toLowerCase().trim()).filter(Boolean) } : {}),
});

export const publicUser = ({ passwordHash, ...u }: User) => u;

async function issueToken(userId: string) {
  const raw = "tw_" + randomBytes(24).toString("hex");
  await db.insert(tokens).values({ hash: sha(raw), userId });
  return raw;
}

export async function userFromRequest(req: Request): Promise<User> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) throw new DomainError("UNAUTHORIZED", "Missing bearer token");
  const rows = await db.select({ u: users }).from(tokens).innerJoin(users, eq(tokens.userId, users.id)).where(eq(tokens.hash, sha(m[1].trim())));
  if (!rows[0]) throw new DomainError("UNAUTHORIZED", "Invalid token");
  return rows[0].u;
}

const creds = z.object({ email: z.string().email().max(200).transform((e) => e.toLowerCase()), password: z.string().min(8).max(200) });

export async function signup(body: unknown) {
  const { email, password, ...rest } = creds.merge(profileSchema).parse(body);
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (exists) throw new DomainError("CONFLICT", "Email already registered");
  const [u] = await db.insert(users).values({ email, passwordHash: await bcrypt.hash(password, 10), ...normProfile(rest) }).returning();
  return { user: publicUser(u), token: await issueToken(u.id) };
}

export async function login(body: unknown) {
  const { email, password } = creds.parse(body);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u || !(await bcrypt.compare(password, u.passwordHash))) throw new DomainError("UNAUTHORIZED", "Wrong email or password");
  return { user: publicUser(u), token: await issueToken(u.id) };
}

export async function updateProfile(user: User, body: unknown) {
  const p = normProfile(profileSchema.parse(body));
  if (!Object.keys(p).length) return publicUser(user);
  const [u] = await db.update(users).set(p).where(eq(users.id, user.id)).returning();
  return publicUser(u);
}

/** POST /api/eval/token — fresh user per call, returns bearer token (also valid for /mcp). */
export async function createEvalUser(body: unknown) {
  const p = normProfile(profileSchema.parse(body ?? {}));
  const id = randomBytes(8).toString("hex");
  const [u] = await db.insert(users).values({
    email: `eval-${id}@eval.twiggy.local`, passwordHash: await bcrypt.hash(randomBytes(16).toString("hex"), 4), ...p,
  }).returning();
  return { token: await issueToken(u.id) };
}
