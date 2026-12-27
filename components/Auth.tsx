"use client";
import { useEffect, useState } from "react";
import Brand from "./Brand";
import OtpInput from "./OtpInput";
import { ProfileFields, emptyPF } from "./ProfileFields";
import { COUNTRY_CODES } from "@/lib/client";

type Screen = "signin" | "mobile" | "signup" | "forgot" | "otp";
type Flow = "login" | "register" | "phone" | "reset";
type Chal = { id: string; dest: string; flow: Flow; channel: string; soon?: boolean; resendAt: number };

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message ?? "Something went wrong. Please try again."), j.error ?? {});
  return j;
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Auth({ onAuthed }: { onAuthed: (token: string) => void }) {
  const [screen, setScreen] = useState<Screen>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [cc, setCc] = useState("+91");
  const [num, setNum] = useState("");
  const [pf, setPf] = useState(emptyPF);
  const [chal, setChal] = useState<Chal | null>(null);
  const [code, setCode] = useState("");
  const [newPw, setNewPw] = useState("");
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (screen !== "otp") return; const h = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(h); }, [screen]);
  const wait = chal ? Math.max(0, Math.ceil((chal.resendAt - now) / 1000)) : 0;

  const go = (s: Screen) => { setScreen(s); setErr(""); setNote(""); setCode(""); };
  async function run(fn: () => Promise<void>) { setErr(""); setNote(""); setBusy(true); try { await fn(); } catch (e: any) { setErr(e.message); if (e.code === "TOO_MANY_ATTEMPTS" || e.code === "CODE_EXPIRED") setCode(""); } setBusy(false); }
  const begin = (j: any, flow: Flow) => { setChal({ id: j.challengeId, dest: j.destination, flow, channel: j.channel, soon: !!j.otpComingSoon, resendAt: Date.now() + (j.resendAfterSec ?? 60) * 1000 }); setCode(""); setNewPw(""); setScreen("otp"); };

  const signIn = () => run(async () => {
    if (!EMAIL_RE.test(email.trim())) throw new Error("Enter a valid email address.");
    if (!password) throw new Error("Enter your password.");
    begin(await post("/api/auth/login", { email, password }), "login");
  });
  const signUp = () => run(async () => {
    if (!EMAIL_RE.test(email.trim())) throw new Error("Enter a valid email address.");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");
    begin(await post("/api/auth/signup", { email, password, ...pf }), "register");
  });
  const mobile = () => run(async () => {
    const digits = num.replace(/\D/g, "");
    if (digits.length < 7) throw new Error("Enter a valid mobile number.");
    begin(await post("/api/auth/mobile/start", { phone: cc + digits }), "phone");
  });
  const forgot = () => run(async () => {
    if (!EMAIL_RE.test(email.trim())) throw new Error("Enter a valid email address.");
    begin(await post("/api/auth/forgot", { email }), "reset");
  });
  const verify = (c = code) => run(async () => {
    if (!chal) return;
    if (c.length !== 6) throw new Error("Enter the 6-digit code.");
    if (chal.flow === "reset" && newPw.length < 8) throw new Error("New password must be at least 8 characters.");
    const j = await post("/api/auth/otp/verify", { challengeId: chal.id, code: c, newPassword: chal.flow === "reset" ? newPw : undefined });
    if (j.reset) { setPassword(""); go("signin"); setNote("Password updated. Sign in with your new password."); return; }
    localStorage.setItem("tw_token", j.token);
    onAuthed(j.token);
  });
  const resend = () => run(async () => {
    const j = await post("/api/auth/otp/resend", { challengeId: chal!.id });
    setChal({ ...chal!, resendAt: Date.now() + (j.resendAfterSec ?? 60) * 1000 }); setCode(""); setNote("A new code is on its way.");
  });

  const tabs = screen === "signin" || screen === "mobile";
  return (
    <div className="auth">
      <div className="auth-hero">
        <Brand size={44} />
        <h1>Good food.<br />Great choices.</h1>
        <p>Order from the best restaurants in your city, all in one place. Tell Genie what you crave and we'll match your diet and budget.</p>
        <div><span className="tag">🌿 Veg &amp; Jain options</span><span className="tag">💰 Budget friendly</span></div>
        <div className="auth-photo" style={{ backgroundImage: "url(/img/login-hero.jpg)" }} />
      </div>
      <div className="auth-form">
        <div className="form">
          {screen !== "otp" && <div className="auth-logo"><img src="/brand/logo-full.png" alt="twiggy" width={84} height={84} /></div>}
          {tabs && (
            <>
              <h2>Welcome back</h2><p className="sub">Sign in to continue ordering on twiggy.</p>
              <div className="seg"><button className={screen === "signin" ? "on" : ""} onClick={() => go("signin")}>Email</button><button className={screen === "mobile" ? "on" : ""} onClick={() => go("mobile")}>Mobile</button></div>
            </>
          )}
          {screen === "signin" && (
            <>
              <label className="lbl2">Email</label>
              <div className="field"><span>✉️</span><input type="email" autoComplete="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <label className="lbl2">Password</label>
              <div className="field"><span>🔒</span><input type={show ? "text" : "password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && signIn()} />
                <button type="button" className="eye" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? "🙈" : "👁️"}</button></div>
              <a className="lnk" onClick={() => go("forgot")}>Forgot password?</a>
              <button className="btn primary pill-btn" disabled={busy} onClick={signIn}>{busy ? "Checking…" : "Sign in"}</button>
            </>
          )}
          {screen === "mobile" && (
            <>
              <label className="lbl2">Mobile number</label>
              <div className="phone"><select value={cc} onChange={(e) => setCc(e.target.value)}>{COUNTRY_CODES.map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}</select>
                <div className="field"><span>📱</span><input inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" value={num} onChange={(e) => setNum(e.target.value)} onKeyDown={(e) => e.key === "Enter" && mobile()} /></div></div>
              <p className="sub" style={{ margin: 0 }}>We'll text you a 6-digit code. New number? We'll create your account.</p>
              <button className="btn primary pill-btn" disabled={busy} onClick={mobile}>{busy ? "Sending…" : "Send code"}</button>
            </>
          )}
          {screen === "signup" && (
            <>
              <h2>Create your account</h2><p className="sub">We'll email you a code to confirm it's you.</p>
              <div className="field"><span>✉️</span><input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="field"><span>🔒</span><input type={show ? "text" : "password"} autoComplete="new-password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" className="eye" aria-label="Toggle password" onClick={() => setShow(!show)}>{show ? "🙈" : "👁️"}</button></div>
              <ProfileFields f={pf} set={setPf} />
              <button className="btn primary pill-btn" disabled={busy} onClick={signUp}>{busy ? "Sending code…" : "Create account"}</button>
            </>
          )}
          {screen === "forgot" && (
            <>
              <h2>Reset password</h2><p className="sub">Enter your email and we'll send a code if an account exists.</p>
              <div className="field"><span>✉️</span><input type="email" placeholder="Enter your email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === "Enter" && forgot()} /></div>
              <button className="btn primary pill-btn" disabled={busy} onClick={forgot}>{busy ? "Sending…" : "Send code"}</button>
            </>
          )}
          {screen === "otp" && chal && (
            <>
              <h2>Verify it's you</h2>
              {chal.soon ? <p className="sub"><b>OTP delivery is coming soon.</b> Until then, enter <b>000000</b> to continue.</p> : <p className="sub">Enter the 6-digit code we {chal.channel === "email" ? "emailed" : "texted"} to <b>{chal.dest}</b>. It expires in 5 minutes.</p>}
              <OtpInput value={code} onChange={setCode} disabled={busy} onComplete={(c) => chal.flow !== "reset" && verify(c)} />
              {chal.flow === "reset" && <div className="field"><span>🔒</span><input type={show ? "text" : "password"} autoComplete="new-password" placeholder="New password (8+ characters)" value={newPw} onChange={(e) => setNewPw(e.target.value)} /></div>}
              <button className="btn primary pill-btn" disabled={busy || code.length !== 6} onClick={() => verify()}>{busy ? "Verifying…" : chal.flow === "reset" ? "Update password" : "Verify and continue"}</button>
              <div className="row-between">
                <button className="lnk-btn" disabled={busy || wait > 0} onClick={resend}>{wait > 0 ? `Resend code in ${wait}s` : "Resend code"}</button>
                <button className="lnk-btn" onClick={() => go(chal.flow === "register" ? "signup" : chal.flow === "phone" ? "mobile" : chal.flow === "reset" ? "forgot" : "signin")}>Change {chal.channel === "email" ? "email" : "number"}</button>
              </div>
            </>
          )}
          {err && <div className="err" role="alert">{err}</div>}
          {note && <div className="ok">{note}</div>}
          {screen !== "otp" && (
            <p className="switch">
              {screen === "signup" || screen === "forgot" ? <>Back to <a onClick={() => go("signin")}>Sign in</a></> : <>New to twiggy? <a onClick={() => go("signup")}>Create account</a></>}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
