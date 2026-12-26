// Email (Resend) and SMS (Twilio Verify) over plain HTTPS: no extra dependencies. Secrets stay server-side.
import { DomainError } from "@/domain/errors";

const isDev = () => process.env.NODE_ENV === "development";
/** Local convenience ONLY: honoured exclusively under `next dev`, never in a production build. */
export const devBypass = () => isDev() && process.env.AUTH_DEV_OTP_BYPASS === "true";

function fail(code: string, devMsg: string, prodMsg: string): never {
  console.error(`[providers] ${devMsg}`);
  throw new DomainError(code, isDev() ? devMsg : prodMsg);
}
const EMAIL_FAIL = "We couldn't send the email right now. Please try again shortly.";
const SMS_FAIL = "We couldn't send the SMS right now. Check the number and try again.";

export async function sendEmail(a: { to: string; subject: string; html: string; text: string; idempotencyKey?: string }) {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  if (!key || !from) fail("DELIVERY_FAILED", "Email is not configured: set RESEND_API_KEY and EMAIL_FROM (see UPDATE_GUIDE.md).", EMAIL_FAIL);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", ...(a.idempotencyKey ? { "Idempotency-Key": a.idempotencyKey } : {}) },
    body: JSON.stringify({ from, to: [a.to], subject: a.subject, html: a.html, text: a.text }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!res || !res.ok) fail("DELIVERY_FAILED", `Resend rejected the email (${res?.status ?? "network error"}): ${res ? (await res.text()).slice(0, 200) : ""}`, EMAIL_FAIL);
}

function twilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN, svc = process.env.TWILIO_VERIFY_SERVICE_SID;
  if (!sid || !tok || !svc) fail("DELIVERY_FAILED", "SMS is not configured: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_SID (see UPDATE_GUIDE.md).", SMS_FAIL);
  return { auth: "Basic " + Buffer.from(`${sid}:${tok}`).toString("base64"), base: `https://verify.twilio.com/v2/Services/${svc}` };
}
const form = (o: Record<string, string>) => ({ "content-type": "application/x-www-form-urlencoded", body: new URLSearchParams(o) });

export async function smsStart(to: string) {
  const { auth, base } = twilio();
  const f = form({ To: to, Channel: "sms" });
  const res = await fetch(`${base}/Verifications`, { method: "POST", headers: { authorization: auth, "content-type": f["content-type"] }, body: f.body, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res || !res.ok) fail("DELIVERY_FAILED", `Twilio Verify rejected the request (${res?.status ?? "network error"}): ${res ? (await res.text()).slice(0, 200) : ""}`, SMS_FAIL);
}

/** true = approved, false = wrong/expired code. Throws only on provider failure. */
export async function smsCheck(to: string, code: string): Promise<boolean> {
  const { auth, base } = twilio();
  const f = form({ To: to, Code: code });
  const res = await fetch(`${base}/VerificationCheck`, { method: "POST", headers: { authorization: auth, "content-type": f["content-type"] }, body: f.body, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!res) fail("DELIVERY_FAILED", "Twilio Verify is unreachable.", SMS_FAIL);
  if (res.status === 404) return false; // no pending verification (expired / already used)
  if (!res.ok) fail("DELIVERY_FAILED", `Twilio Verify check failed (${res.status}): ${(await res.text()).slice(0, 200)}`, SMS_FAIL);
  return ((await res.json()) as { status?: string }).status === "approved";
}
