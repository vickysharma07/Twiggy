"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";

type Item = { k: "user" | "bot" | "tool" | "status" | "err"; text?: string; name?: string; args?: any; ok?: boolean };
const TERMINAL = ["DELIVERED", "CANCELLED"];

async function readSSE(res: Response, cb: (e: any) => void) {
  const r = res.body!.getReader(), d = new TextDecoder();
  let b = "";
  for (;;) {
    const { done, value } = await r.read();
    if (done) break;
    b += d.decode(value, { stream: true });
    let i: number;
    while ((i = b.indexOf("\n\n")) >= 0) {
      const line = b.slice(0, i).split("\n").find((l) => l.startsWith("data:"));
      b = b.slice(i + 2);
      if (line) cb(JSON.parse(line.slice(5)));
    }
  }
}

const box: CSSProperties = { border: "1px solid #ddd", borderRadius: 8, padding: 12, background: "#fff" };
const inp: CSSProperties = { padding: 8, border: "1px solid #ccc", borderRadius: 6, width: "100%", boxSizing: "border-box" };

function ProfileFields({ f, set }: { f: any; set: (f: any) => void }) {
  const u = (k: string) => (e: any) => set({ ...f, [k]: e.target.value });
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <input style={inp} placeholder="Name" value={f.name} onChange={u("name")} />
      <input style={inp} placeholder="Address" value={f.address} onChange={u("address")} />
      <input style={inp} placeholder="City (e.g. Bengaluru)" value={f.city} onChange={u("city")} />
      <select style={inp} value={f.diet} onChange={u("diet")}>
        <option value="veg">Vegetarian</option><option value="eggetarian">Eggetarian</option>
        <option value="jain">Jain</option><option value="nonveg">Non-veg</option>
      </select>
      <input style={inp} placeholder="Allergens, comma separated" value={f.allergens} onChange={u("allergens")} />
      <input style={inp} type="number" placeholder="Default budget ₹" value={f.budget} onChange={u("budget")} />
    </div>
  );
}
const toProfile = (f: any) => ({
  name: f.name, address: f.address, city: f.city, diet: f.diet, budget: Number(f.budget) || 500,
  allergens: String(f.allergens).split(",").map((s) => s.trim()).filter(Boolean),
});

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [auth, setAuth] = useState({ email: "", password: "" });
  const [pf, setPf] = useState<any>({ name: "", address: "", city: "", diet: "veg", allergens: "", budget: 500 });
  const [msg, setMsg] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [cart, setCart] = useState<any>(null);
  const [order, setOrder] = useState<any>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const hist = useRef<any[]>([]);
  const curBot = useRef(false);
  const lastStatus = useRef("");
  const endRef = useRef<HTMLDivElement>(null);
  const hdr = (t = token) => ({ authorization: `Bearer ${t}`, "content-type": "application/json" });

  useEffect(() => { const t = localStorage.getItem("tw_token"); if (t) boot(t); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [items]);

  async function boot(t: string) {
    const r = await fetch("/api/auth/me", { headers: hdr(t) });
    if (!r.ok) { localStorage.removeItem("tw_token"); return; }
    const u = await r.json();
    setToken(t); setUser(u);
    setPf({ name: u.name, address: u.address, city: u.city, diet: u.diet, allergens: u.allergens.join(", "), budget: u.budget });
    fetch("/api/cart", { headers: hdr(t) }).then((x) => x.json()).then(setCart);
  }
  async function submitAuth() {
    setMsg("");
    const body = mode === "signup" ? { ...auth, ...toProfile(pf) } : auth;
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error?.message ?? "Failed");
    localStorage.setItem("tw_token", j.token);
    boot(j.token);
  }
  async function saveProfile() {
    const r = await fetch("/api/auth/me", { method: "PATCH", headers: hdr(), body: JSON.stringify(toProfile(pf)) });
    const j = await r.json();
    if (r.ok) { setUser(j); setShowProfile(false); } else setMsg(j.error?.message ?? "Failed");
  }
  function logout() { localStorage.removeItem("tw_token"); setToken(null); setUser(null); setItems([]); setCart(null); setOrder(null); hist.current = []; }

  async function track(id: string) {
    for (let n = 0; n < 12; n++) {
      const res = await fetch(`/api/orders/${id}/stream`, { headers: hdr() });
      if (!res.ok || !res.body) return;
      let term = false;
      await readSSE(res, (o) => {
        if (o.error) return;
        setOrder(o);
        if (o.status !== lastStatus.current) {
          lastStatus.current = o.status;
          setItems((i) => [...i, { k: "status", text: `Order ${o.status.replace(/_/g, " ").toLowerCase()}${o.remainingMin ? ` · ~${o.remainingMin} min left` : ""}` }]);
        }
        if (TERMINAL.includes(o.status)) term = true;
      });
      if (term) return;
    }
  }

  function onEvent(e: any) {
    if (e.type === "text") {
      setItems((i) => {
        if (curBot.current && i[i.length - 1]?.k === "bot") return [...i.slice(0, -1), { k: "bot", text: (i[i.length - 1].text ?? "") + e.delta }];
        curBot.current = true;
        return [...i, { k: "bot", text: e.delta }];
      });
    } else if (e.type === "tool_call") {
      curBot.current = false;
      setItems((i) => [...i, { k: "tool", name: e.name, args: e.args }]);
    } else if (e.type === "tool_result") {
      setItems((i) => {
        const idx = [...i].reverse().findIndex((x) => x.k === "tool" && x.name === e.name && x.ok === undefined);
        if (idx < 0) return i;
        const at = i.length - 1 - idx, c = [...i];
        c[at] = { ...c[at], ok: e.ok, text: e.ok ? "" : e.result?.error?.message ?? "error" };
        return c;
      });
    } else if (e.type === "cart") setCart(e.cart);
    else if (e.type === "order") { lastStatus.current = ""; track(e.orderId); }
    else if (e.type === "done") hist.current = [...hist.current, ...e.messages];
    else if (e.type === "error") setItems((i) => [...i, { k: "err", text: e.message }]);
  }

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setInput(""); setBusy(true); curBot.current = false;
    setItems((i) => [...i, { k: "user", text }]);
    const messages = [...hist.current, { role: "user", content: text }];
    hist.current = messages;
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: hdr(), body: JSON.stringify({ messages }) });
      if (!res.ok) { const j = await res.json(); setItems((i) => [...i, { k: "err", text: j.error?.message ?? "Request failed" }]); }
      else await readSSE(res, onEvent);
    } catch (e: any) { setItems((i) => [...i, { k: "err", text: String(e?.message ?? e) }]); }
    setBusy(false);
  }

  if (!token)
    return (
      <main style={{ maxWidth: 380, margin: "40px auto", padding: 16 }}>
        <h1>Twiggy Genie</h1>
        <div style={{ ...box, display: "grid", gap: 8 }}>
          <input style={inp} placeholder="Email" value={auth.email} onChange={(e) => setAuth({ ...auth, email: e.target.value })} />
          <input style={inp} type="password" placeholder="Password (8+ chars)" value={auth.password} onChange={(e) => setAuth({ ...auth, password: e.target.value })} />
          {mode === "signup" && <ProfileFields f={pf} set={setPf} />}
          <button onClick={submitAuth} style={{ ...inp, background: "#fc8019", color: "#fff", border: 0, cursor: "pointer" }}>{mode === "signup" ? "Sign up" : "Log in"}</button>
          <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "signup" : "login"); }}>{mode === "login" ? "New here? Sign up" : "Have an account? Log in"}</a>
          {msg && <div style={{ color: "crimson" }}>{msg}</div>}
        </div>
      </main>
    );

  return (
    <main style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 12, padding: 12, height: "100vh", boxSizing: "border-box", background: "#f6f6f6" }}>
      <section style={{ ...box, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <header style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <b>Genie · {user?.diet} · ₹{user?.budget}{user?.allergens?.length ? ` · avoids ${user.allergens.join(", ")}` : ""}</b>
          <span><a href="#" onClick={(e) => { e.preventDefault(); setShowProfile(!showProfile); }}>Profile</a> · <a href="#" onClick={(e) => { e.preventDefault(); logout(); }}>Log out</a></span>
        </header>
        {showProfile && (<div style={{ ...box, marginBottom: 8 }}><ProfileFields f={pf} set={setPf} /><button onClick={saveProfile} style={{ marginTop: 6 }}>Save</button>{msg}</div>)}
        <div style={{ flex: 1, overflowY: "auto", display: "grid", gap: 6, alignContent: "start" }}>
          {items.length === 0 && <i style={{ color: "#888" }}>Try: “order something spicy under ₹300 that arrives in 30 minutes”</i>}
          {items.map((m, i) =>
            m.k === "tool" ? (
              <details key={i} style={{ fontSize: 12, color: m.ok === false ? "crimson" : "#555", background: "#fafafa", padding: "2px 6px", borderRadius: 4 }}>
                <summary>{m.ok === undefined ? "⏳" : m.ok ? "✓" : "✗"} {m.name}{m.text ? ` — ${m.text}` : ""}</summary>
                <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(m.args)}</pre>
              </details>
            ) : (
              <div key={i} style={{
                justifySelf: m.k === "user" ? "end" : "start", maxWidth: "85%", whiteSpace: "pre-wrap", padding: "6px 10px", borderRadius: 10,
                background: m.k === "user" ? "#fc8019" : m.k === "err" ? "#fde" : m.k === "status" ? "#e8f5e9" : "#eee", color: m.k === "user" ? "#fff" : "#000",
              }}>{m.text}</div>
            ),
          )}
          <div ref={endRef} />
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          {cart && !cart.empty && <button disabled={busy} onClick={() => send("yes")}>Yes, place it</button>}
          <input style={inp} value={input} disabled={busy} placeholder="Ask Genie…" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(input)} />
          <button disabled={busy} onClick={() => send(input)}>Send</button>
        </div>
      </section>
      <aside style={{ display: "grid", gap: 12, alignContent: "start" }}>
        <div style={box}>
          <b>Cart</b>
          {!cart || cart.empty ? <div style={{ color: "#888" }}>Empty</div> : (
            <>
              <div>{cart.restaurant?.name}</div>
              {cart.lines.map((l: any) => <div key={l.dishId} style={{ display: "flex", justifyContent: "space-between" }}><span>{l.qty}× {l.name}</span><span>₹{l.price * l.qty}</span></div>)}
              <hr /><div style={{ display: "flex", justifyContent: "space-between" }}><b>Total</b><b>₹{cart.total}</b></div>
              <div style={{ fontSize: 12 }}>ETA ~{cart.etaMin} min{cart.overBudget ? " · over budget" : ""}</div>
              {cart.warnings.map((w: string) => <div key={w} style={{ color: "crimson", fontSize: 12 }}>{w}</div>)}
            </>
          )}
        </div>
        {order && (
          <div style={box}>
            <b>Order tracking</b>
            <div>{order.restaurantName}</div>
            <div style={{ fontWeight: 600 }}>{order.status.replace(/_/g, " ")}</div>
            <div style={{ fontSize: 12 }}>₹{order.total} · {order.remainingMin ? `~${order.remainingMin} min left` : "done"}</div>
          </div>
        )}
      </aside>
    </main>
  );
}
