"use client";
import { useEffect, useRef, useState } from "react";
import { readSSE, rupee, TERMINAL } from "@/lib/client";

const LABEL: Record<string, string> = {
  search_restaurants: "Searching restaurants", get_menu: "Reading the menu", add_to_cart: "Updating your cart", view_cart: "Checking your cart",
  preview_order: "Preparing your order preview", place_order: "Placing your order", track_order: "Checking order status", cancel_order: "Cancelling the order",
};
const SUGGEST = ["Order something spicy under ₹300 that arrives in 30 minutes", "Surprise me with a veg dinner under ₹400", "Something sweet for dessert", "Mere liye kuch halka khana do"];
const bold = (s: string) => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
/** Safe mini-markdown: bold text and numbered or bulleted options (tappable). No raw HTML. */
function Reply({ text, onPick, busy }: { text: string; onPick: (t: string) => void; busy: boolean }) {
  return <>{text.split("\n").filter((l) => l.trim()).map((line, i) => {
    const m = /^\s*(?:\d+[.)]|[-•*])\s+(.*)$/.exec(line);
    if (!m) return <p key={i}>{bold(line)}</p>;
    const name = /\*\*(.+?)\*\*/.exec(m[1])?.[1];
    return name ? <button key={i} className="opt" disabled={busy} onClick={() => onPick(`Add ${name} (${m[1].replace(/\*\*/g, "")}) to my cart`)}><span>{bold(m[1])}</span><em>Add</em></button>
      : <p key={i}>• {bold(m[1])}</p>;
  })}</>;
}
type Item = { k: "user" | "bot" | "tool" | "status" | "err" | "preview"; text?: string; name?: string; args?: any; ok?: boolean; data?: any };

export default function Genie({ token, open, onClose, onCart, onOrder, seed }: { token: string; open: boolean; onClose: () => void; onCart: (c: any) => void; onOrder: (id: string) => void; seed?: { text: string; n: number } | null }) {
  const [items, setItems] = useState<Item[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const hist = useRef<any[]>([]);
  const curBot = useRef(false);
  const lastStatus = useRef("");
  const endRef = useRef<HTMLDivElement>(null);
  const hdr = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [items, open]);

  async function track(id: string) {
    for (let n = 0; n < 12; n++) {
      const res = await fetch(`/api/orders/${id}/stream`, { headers: hdr });
      if (!res.ok || !res.body) return;
      let term = false;
      await readSSE(res, (o) => {
        if (o.error) return;
        if (o.status !== lastStatus.current) {
          lastStatus.current = o.status;
          setItems((i) => [...i, { k: "status", text: `🛵 Order ${o.status.replace(/_/g, " ").toLowerCase()}${o.remainingMin ? ` · ~${o.remainingMin} min left` : ""}` }]);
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
        const c = [...i];
        if (idx >= 0) { const at = i.length - 1 - idx; c[at] = { ...c[at], ok: e.ok, text: e.ok ? "" : e.result?.error?.message ?? "error" }; }
        if (e.ok && e.name === "preview_order") c.push({ k: "preview", data: e.result });
        return c;
      });
    } else if (e.type === "cart") onCart(e.cart);
    else if (e.type === "order") { lastStatus.current = ""; onOrder(e.orderId); track(e.orderId); }
    else if (e.type === "done") hist.current = [...hist.current, ...e.messages];
    else if (e.type === "error") setItems((i) => [...i, { k: "err", text: e.message }]);
  }

  useEffect(() => { if (seed?.text) send(seed.text); }, [seed?.n]); // message typed in the homepage "Ask Genie" bar

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setInput(""); setBusy(true); curBot.current = false;
    setItems((i) => [...i, { k: "user", text }]);
    const messages = [...hist.current, { role: "user", content: text }];
    hist.current = messages;
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: hdr, body: JSON.stringify({ messages }) });
      if (!res.ok) { const j = await res.json(); setItems((i) => [...i, { k: "err", text: j.error?.message ?? "Request failed" }]); }
      else await readSSE(res, onEvent);
    } catch (e: any) { setItems((i) => [...i, { k: "err", text: String(e?.message ?? e) }]); }
    setBusy(false);
  }

  return (
    <aside className={"drawer" + (open ? " open" : "")}>
      <div className="dh"><span>✨ Genie <span style={{ fontWeight: 400, fontSize: 12, color: "#6b6b6b" }}>your ordering assistant</span></span><button className="x" onClick={onClose}>×</button></div>
      <div className="db chat">
        {items.length === 0 && (
          <div>
            <div className="bub bot">Hi! Namaste! English ya Hinglish, jaise aapko pasand ho. Tell me what you're craving and I'll find it, check your diet and allergens, and build the cart. I always show you a preview and wait for your “yes”.</div>
            <div className="sug">{SUGGEST.map((s) => <button key={s} className="chip" disabled={busy} onClick={() => send(s)}>{s}</button>)}</div>
          </div>
        )}
        {items.map((m, i) =>
          m.k === "tool" ? (
            <details key={i} className={"trace" + (m.ok === false ? " bad" : "")}>
              <summary>{m.ok === undefined ? "⏳" : m.ok ? "✓" : "✗"} {LABEL[m.name ?? ""] ?? m.name}{m.text ? ` — ${m.text}` : ""}</summary>
              <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(m.args)}</pre>
            </details>
          ) : m.k === "preview" ? (
            <div key={i} className="pcard">
              <b>{m.data.restaurant?.name}</b>
              {m.data.lines.map((l: any) => <div className="line" key={l.dishId}><span>{l.qty}× {l.name}</span><span>{rupee(l.price * l.qty)}</span></div>)}
              <div className="total"><span>Total</span><span>{rupee(m.data.total)}</span></div>
              <div className="dsub">ETA ~{m.data.etaMin} min{m.data.overBudget ? " · over your budget" : ""}{m.data.requiresHighValueAck ? " · above ₹2,000" : ""}</div>
              <button className="btn primary full" style={{ marginTop: 10 }} disabled={busy} onClick={() => send("yes")}>Yes, place it</button>
            </div>
          ) : <div key={i} className={"bub " + m.k}>{m.k === "bot" ? <Reply text={m.text ?? ""} busy={busy} onPick={send} /> : m.text}</div>,
        )}
        <div ref={endRef} />
      </div>
      <div className="df" style={{ display: "flex", gap: 8 }}>
        <input className="inp" value={input} disabled={busy} placeholder="Ask Genie…" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send(input)} />
        <button className="btn primary" disabled={busy} onClick={() => send(input)}>Send</button>
      </div>
    </aside>
  );
}
