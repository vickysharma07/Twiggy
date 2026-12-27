import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

const state = vi.hoisted(() => ({ found: [] as any[], inserted: [] as any[] }));
vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => state.found }) }),
    insert: () => ({
      values: (v: any) => {
        state.inserted.push(v);
        const done: any = Promise.resolve();
        done.onConflictDoNothing = () => ({ returning: async () => [{ id: "u1", emailVerifiedAt: null, ...v }] });
        return done;
      },
    }),
  },
}));
vi.mock("@/lib/ratelimit", () => ({ hit: vi.fn(), sha: (s: string) => s, ipOf: () => "ip" }));

import { completeChallenge, login, signup, startForgot, startMobile } from "@/lib/authflows";

const creds = { email: "A@Example.com", password: "password123" };
const account = () => ({ id: "u1", email: "a@example.com", passwordHash: bcrypt.hashSync(creds.password, 4), emailVerifiedAt: null });

beforeEach(() => { state.found = []; state.inserted = []; delete process.env.AUTH_OTP_ENABLED; });

describe("email/password auth", () => {
  it("signup stores a hash, leaves email unverified and returns a session", async () => {
    const r = await signup(creds, "ip");
    expect(r.token).toMatch(/^tw_/);
    expect(r.user.emailVerified).toBe(false);
    expect(r.user).not.toHaveProperty("passwordHash");
    expect(state.inserted[0].passwordHash).not.toBe(creds.password);
    expect(state.inserted[0].emailVerifiedAt).toBeUndefined();
    expect(state.inserted[1].expiresAt).toBeInstanceOf(Date);
  });
  it("signup cannot take over an existing account", async () => {
    state.found = [account()];
    await expect(signup({ ...creds, password: "different123" }, "ip")).rejects.toMatchObject({ code: "CONFLICT" });
    expect(state.inserted).toHaveLength(0);
  });
  it("login works with the right password only", async () => {
    state.found = [account()];
    expect((await login(creds, "ip")).token).toMatch(/^tw_/);
    await expect(login({ ...creds, password: "wrong-password" }, "ip")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  });
  it("rejects bad input", async () => {
    await expect(signup({ email: "x", password: "1" }, "ip")).rejects.toThrow();
  });
  it("OTP flows are off, including fixed codes", async () => {
    for (const p of [startMobile({ phone: "+919876543210" }, "ip"), startForgot({ email: creds.email }, "ip"), completeChallenge({ challengeId: "x", code: "000000" }, null, "ip")])
      await expect(p).rejects.toMatchObject({ code: "COMING_SOON" });
  });
});
