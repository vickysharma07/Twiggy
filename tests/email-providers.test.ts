import { describe, it, expect } from "vitest";
import { orderEmail, otpEmail } from "../lib/emailTemplates";
import { sendEmail, smsCheck, smsStart } from "../lib/providers";

const env = (o: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(o)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
const mockFetch = (fn: (url: string, init: any) => any) => { const g: any = globalThis; const old = g.fetch; g.fetch = async (u: string, i: any) => fn(u, i); return () => { g.fetch = old; }; };
const res = (status: number, body: unknown = {}) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });

describe("emails", () => {
  const o = { name: "Vicky <b>", orderId: "11111111-2222-3333-4444-555555555555", restaurant: "Spice House 64", items: [{ name: "Paneer <script>x</script>", qty: 2, price: 150 }], total: 300, payment: "Cash on delivery", address: "12 MG Road", etaMin: 32 };
  it("order confirmation has every required field and escapes HTML", () => {
    const m = orderEmail(o);
    for (const s of ["Vicky", o.orderId, "Spice House 64", "2 × Paneer", "₹300", "Cash on delivery", "12 MG Road", "32 minutes"]) expect(m.html).toContain(s);
    expect(m.html).not.toContain("<script>");
    expect(m.text).toContain("Total: ₹300");
    expect(m.subject).toContain("Spice House 64");
  });
  it("otp email contains the code", () => {
    const m = otpEmail("123456", "sign in to twiggy");
    expect(m.html).toContain("123456"); expect(m.subject).toContain("123456");
  });
});

describe("providers", () => {
  it("email without credentials fails with DELIVERY_FAILED", async () => {
    env({ RESEND_API_KEY: undefined, EMAIL_FROM: undefined, NODE_ENV: "production" });
    const e: any = await sendEmail({ to: "a@b.co", subject: "s", html: "h", text: "t" }).catch((x) => x);
    expect(e.code).toBe("DELIVERY_FAILED");
    expect(e.message).not.toContain("RESEND_API_KEY"); // no config details leak in production
  });
  it("Resend request is well formed", async () => {
    env({ RESEND_API_KEY: "re_test", EMAIL_FROM: "twiggy <a@b.co>" });
    let seen: any;
    const undo = mockFetch((u, i) => { seen = { u, i }; return res(200, { id: "1" }); });
    await sendEmail({ to: "x@y.co", subject: "S", html: "H", text: "T", idempotencyKey: "order-confirmation-1" });
    undo();
    expect(seen.u).toBe("https://api.resend.com/emails");
    expect(seen.i.headers.authorization).toBe("Bearer re_test");
    expect(seen.i.headers["Idempotency-Key"]).toBe("order-confirmation-1");
    expect(JSON.parse(seen.i.body).to[0]).toBe("x@y.co");
  });
  it("provider errors surface as DELIVERY_FAILED", async () => {
    env({ RESEND_API_KEY: "re_test", EMAIL_FROM: "a@b.co" });
    const undo = mockFetch(() => res(422, { message: "bad" }));
    const e: any = await sendEmail({ to: "x@y.co", subject: "S", html: "H", text: "T" }).catch((x) => x);
    undo(); expect(e.code).toBe("DELIVERY_FAILED");
  });
  it("Twilio Verify start + check", async () => {
    env({ TWILIO_ACCOUNT_SID: "ACx", TWILIO_AUTH_TOKEN: "tok", TWILIO_VERIFY_SERVICE_SID: "VAy" });
    const calls: any[] = [];
    let undo = mockFetch((u, i) => { calls.push({ u, i }); return res(201, { status: "pending" }); });
    await smsStart("+919876543210"); undo();
    expect(calls[0].u).toBe("https://verify.twilio.com/v2/Services/VAy/Verifications");
    expect(String(calls[0].i.body)).toContain("Channel=sms");
    expect(calls[0].i.headers.authorization).toBe("Basic " + Buffer.from("ACx:tok").toString("base64"));
    undo = mockFetch(() => res(200, { status: "approved" })); expect(await smsCheck("+919876543210", "123456")).toBe(true); undo();
    undo = mockFetch(() => res(200, { status: "pending" })); expect(await smsCheck("+919876543210", "000000")).toBe(false); undo();
    undo = mockFetch(() => res(404, {})); expect(await smsCheck("+919876543210", "123456")).toBe(false); undo();
  });
  it("SMS without credentials fails with DELIVERY_FAILED", async () => {
    env({ TWILIO_ACCOUNT_SID: undefined, TWILIO_AUTH_TOKEN: undefined, TWILIO_VERIFY_SERVICE_SID: undefined });
    const e: any = await smsStart("+919876543210").catch((x) => x);
    expect(e.code).toBe("DELIVERY_FAILED");
  });
});
