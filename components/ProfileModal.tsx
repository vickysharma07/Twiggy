"use client";
import { useState } from "react";
import OtpInput from "./OtpInput";
import { ProfileFields, type PF } from "./ProfileFields";
import { COUNTRY_CODES, Call } from "@/lib/client";

type Link = { id: string; channel: "email" | "sms"; dest: string };

export default function ProfileModal({ user, call, onClose, onSaved, onLogout, focus }: { user: any; call: Call; onClose: () => void; onSaved: (u: any, msg?: string) => void; onLogout: () => void; focus?: "email" }) {
  const [pf, setPf] = useState<PF>({ name: user.name, address: user.address, city: user.city || "Bengaluru", diet: user.diet, allergens: user.allergens, budget: user.budget });
  const [email, setEmail] = useState(user.email ?? "");
  const [cc, setCc] = useState("+91");
  const [num, setNum] = useState("");
  const [link, setLink] = useState<Link | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setErr(""); setBusy(true); try { await fn(); } catch (e: any) { setErr(e.message); } setBusy(false); };

  const save = () => run(async () => { onSaved(await call("/api/auth/me", "PATCH", pf), "Profile updated"); onClose(); });
  const startLink = (channel: "email" | "sms") => run(async () => {
    const destination = channel === "email" ? email.trim() : cc + num.replace(/\D/g, "");
    const j = await call("/api/auth/link/start", "POST", { channel, destination });
    setLink({ id: j.challengeId, channel, dest: j.destination }); setCode("");
  });
  const verify = (c = code) => run(async () => {
    if (!link) return;
    const j = await call("/api/auth/otp/verify", "POST", { challengeId: link.id, code: c });
    onSaved(j.user, link.channel === "email" ? "Email verified" : "Mobile number verified"); setLink(null); setCode("");
  });

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal">
        <div className="dh" style={{ padding: 0, border: 0, marginBottom: 8 }}><span>Your profile</span><button className="x" onClick={onClose}>×</button></div>
        <div className="form" style={{ width: "100%" }}>
          {link ? (
            <>
              <p className="sub">Enter the code we sent to <b>{link.dest}</b>.</p>
              <OtpInput value={code} onChange={setCode} disabled={busy} onComplete={verify} />
              <button className="btn primary full" disabled={busy || code.length !== 6} onClick={() => verify()}>{busy ? "Verifying…" : "Verify"}</button>
              <button className="btn full" onClick={() => setLink(null)}>Cancel</button>
            </>
          ) : (
            <>
              <div className="lbl2">Email {user.emailVerified && <span className="verified">✓ Verified</span>}</div>
              {user.emailVerified ? <div className="dsub">{user.email}</div> : (
                <>
                  <div className="dsub" style={{ color: focus ? "#b45309" : undefined }}>{user.phone && !user.email ? "Add and verify an email to place orders and get confirmations." : "Verify your email to place orders."}</div>
                  <div style={{ display: "flex", gap: 8 }}><input className="inp" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /><button className="btn primary" disabled={busy || !email} onClick={() => startLink("email")}>Send code</button></div>
                </>
              )}
              <div className="lbl2">Mobile {user.phoneVerified && <span className="verified">✓ Verified</span>}</div>
              {user.phoneVerified ? <div className="dsub">{user.phone}</div> : (
                <div style={{ display: "flex", gap: 8 }}>
                  <select className="inp" style={{ width: 110 }} value={cc} onChange={(e) => setCc(e.target.value)}>{COUNTRY_CODES.map(([c]) => <option key={c}>{c}</option>)}</select>
                  <input className="inp" inputMode="tel" placeholder="Mobile number" value={num} onChange={(e) => setNum(e.target.value)} /><button className="btn" disabled={busy || num.length < 7} onClick={() => startLink("sms")}>Verify</button>
                </div>
              )}
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />
              <ProfileFields f={pf} set={setPf} />
              <button className="btn primary full" disabled={busy} onClick={save}>Save preferences</button>
              <button className="btn full" onClick={onLogout}>Log out</button>
            </>
          )}
          {err && <div className="err" role="alert">{err}</div>}
        </div>
      </div>
    </>
  );
}
