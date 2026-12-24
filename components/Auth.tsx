"use client";
import { useState } from "react";
import { ProfileFields, emptyPF } from "./ProfileFields";

export default function Auth({ onAuthed }: { onAuthed: (token: string) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pf, setPf] = useState(emptyPF);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setErr(""); setBusy(true);
    try {
      const body = mode === "signup" ? { email, password, ...pf } : { email, password };
      const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error?.message ?? "Failed");
      localStorage.setItem("tw_token", j.token);
      onAuthed(j.token);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <h1>twiggy</h1>
        <p>Hot food, fast. Browse restaurants, or just tell Genie what you're craving — it knows your diet and allergens.</p>
        <p>🍛 Biryani · 🥞 Dosa · 🌮 Street food · 🍰 Desserts</p>
      </div>
      <div className="auth-form">
        <div className="form">
          <h2 style={{ margin: 0 }}>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <input className="inp" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="inp" type="password" placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && mode === "login" && submit()} />
          {mode === "signup" && <ProfileFields f={pf} set={setPf} />}
          {err && <div className="err">{err}</div>}
          <button className="btn primary full" disabled={busy} onClick={submit}>{mode === "login" ? "Log in" : "Sign up"}</button>
          <button className="btn full" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setErr(""); }}>{mode === "login" ? "New here? Sign up" : "Have an account? Log in"}</button>
        </div>
      </div>
    </div>
  );
}
