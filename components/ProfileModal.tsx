"use client";
import { useState } from "react";
import { ProfileFields, type PF } from "./ProfileFields";
import { Call } from "@/lib/client";

export default function ProfileModal({ user, call, onClose, onSaved, onLogout }: { user: any; call: Call; onClose: () => void; onSaved: (u: any, msg?: string) => void; onLogout: () => void; focus?: "email" }) {
  const [pf, setPf] = useState<PF>({ name: user.name, address: user.address, city: user.city || "Bengaluru", diet: user.diet, allergens: user.allergens, budget: user.budget });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => { setErr(""); setBusy(true); try { await fn(); } catch (e: any) { setErr(e.message); } setBusy(false); };

  const save = () => run(async () => { onSaved(await call("/api/auth/me", "PATCH", pf), "Profile updated"); onClose(); });
  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal">
        <div className="dh" style={{ padding: 0, border: 0, marginBottom: 8 }}><span>Your profile</span><button className="x" onClick={onClose}>×</button></div>
        <div className="form" style={{ width: "100%" }}>
          <>
              <div className="lbl2">Email {user.emailVerified ? <span className="verified">✓ Verified</span> : user.email && <span className="dsub">(unverified)</span>}</div>
              <div className="dsub">{user.email ?? "No email on this account"}{!user.emailVerified && " · Verification coming soon"}</div>
              <div className="lbl2">Mobile {user.phoneVerified && <span className="verified">✓ Verified</span>}</div>
              <div className="dsub">{user.phoneVerified ? user.phone : "Coming Soon"}</div>
              <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />
              <ProfileFields f={pf} set={setPf} />
              <button className="btn primary full" disabled={busy} onClick={save}>Save preferences</button>
              <button className="btn full" onClick={onLogout}>Log out</button>
          </>
          {err && <div className="err" role="alert">{err}</div>}
        </div>
      </div>
    </>
  );
}
