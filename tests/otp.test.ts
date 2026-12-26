import { describe, it, expect } from "vitest";
import { MAX_ATTEMPTS, RESEND_COOLDOWN_S, cooldownLeft, genCode, hashCode, maskEmail, maskPhone, normalizeEmail, normalizePhone, safeEqualHex, stateError } from "../domain/otp";

const fresh = (o: Partial<{ attempts: number; expiresAt: Date; consumedAt: Date | null; lastSentAt: Date }> = {}) =>
  ({ attempts: 0, expiresAt: new Date(Date.now() + 60_000), consumedAt: null, lastSentAt: new Date(), ...o });

describe("otp codes", () => {
  it("generates 6 digit codes", () => { for (let i = 0; i < 200; i++) expect(genCode()).toMatch(/^\d{6}$/); });
  it("is not constant", () => { expect(new Set(Array.from({ length: 50 }, genCode)).size).toBeGreaterThan(30); });
  it("hash binds code to challenge and secret", () => {
    const h = hashCode("s", "c1", "123456");
    expect(safeEqualHex(h, hashCode("s", "c1", "123456"))).toBe(true);
    expect(safeEqualHex(h, hashCode("s", "c1", "123457"))).toBe(false);
    expect(safeEqualHex(h, hashCode("s", "c2", "123456"))).toBe(false);
    expect(safeEqualHex(h, hashCode("other", "c1", "123456"))).toBe(false);
    expect(safeEqualHex(h, "")).toBe(false);
  });
});

describe("challenge state", () => {
  it("accepts a fresh challenge", () => expect(stateError(fresh())).toBeNull());
  it("rejects expired", () => expect(stateError(fresh({ expiresAt: new Date(Date.now() - 1) }))).toBe("EXPIRED"));
  it("rejects used (single-use)", () => expect(stateError(fresh({ consumedAt: new Date() }))).toBe("USED"));
  it("locks after 5 attempts", () => {
    expect(stateError(fresh({ attempts: MAX_ATTEMPTS - 1 }))).toBeNull();
    expect(stateError(fresh({ attempts: MAX_ATTEMPTS }))).toBe("LOCKED");
  });
  it("enforces a 60s resend cooldown", () => {
    expect(RESEND_COOLDOWN_S).toBe(60);
    expect(cooldownLeft({ lastSentAt: new Date() })).toBeGreaterThan(55);
    expect(cooldownLeft({ lastSentAt: new Date(Date.now() - 61_000) })).toBe(0);
  });
});

describe("destinations", () => {
  it("normalises phone numbers to E.164", () => {
    expect(normalizePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizePhone("+1 (415) 555-0100")).toBe("+14155550100");
    expect(normalizePhone("9876543210")).toBeNull();
    expect(normalizePhone("+0123456789")).toBeNull();
    expect(normalizePhone("+91abc")).toBeNull();
  });
  it("normalises and masks", () => {
    expect(normalizeEmail("  A@B.Com ")).toBe("a@b.com");
    expect(maskEmail("vicky@example.com")).toBe("vi***@example.com");
    expect(maskPhone("+919876543210")).toBe("+91*******210");
  });
});
