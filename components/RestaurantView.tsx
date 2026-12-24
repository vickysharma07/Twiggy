"use client";
import { useEffect, useState } from "react";
import { Call, bgFor, cleanText, emojiFor, rupee } from "@/lib/client";

export default function RestaurantView({ pre, call, cart, setQty, onClose }: { pre: any; call: Call; cart: any; setQty: (dishId: string, qty: number) => void; onClose: () => void }) {
  const [m, setM] = useState<any>(null);
  const [err, setErr] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  useEffect(() => { setM(null); call(`/api/restaurants/${pre.id}/menu`).then(setM).catch((e) => setErr(e.message)); }, [pre.id]);
  const qty = (id: string) => cart?.lines?.find((l: any) => l.dishId === id)?.qty ?? 0;
  const r = m?.restaurant ?? pre;
  const dishes = (m?.dishes ?? []).filter((d: any) => !vegOnly || d.diet === "veg").sort((a: any, b: any) => Number(!!a.blockedReason) - Number(!!b.blockedReason) || b.rating - a.rating);
  const open = r.isOpen !== false;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <aside className="drawer wide open">
        <div className="dh"><span>{r.name}</span><button className="x" onClick={onClose}>×</button></div>
        <div className="db">
          <div style={{ background: bgFor(r.cuisines?.[0]), borderRadius: 14, padding: 16, display: "flex", gap: 14, alignItems: "center" }}>
            <div style={{ fontSize: 46 }}>{emojiFor(r.cuisines?.[0])}</div>
            <div>
              <div className="rmeta"><span className="rate">★ {r.rating}</span><span>{r.cuisines?.join(", ")}</span></div>
              {pre.etaMin != null && <div className="rmeta">🕒 ~{pre.etaMin} min · {pre.distanceKm} km</div>}
              {!open && <div className="cancelled">Closed right now</div>}
              {cleanText(r.description) && <div className="dsub">{cleanText(r.description)}</div>}
            </div>
          </div>
          <div style={{ margin: "12px 0" }}><button className={"chip" + (vegOnly ? " on" : "")} onClick={() => setVegOnly(!vegOnly)}>🟢 Veg only</button></div>
          {err && <div className="err">{err}</div>}
          {!m && !err && <div className="dsub">Loading menu…</div>}
          {dishes.map((d: any) => (
            <div key={d.id} className={"dish" + (d.blockedReason ? " blocked" : "")}>
              <div>
                <div className="dname"><span className={"dot " + d.diet} />{d.name}</div>
                <div className="dsub">{rupee(d.price)} · {"🌶".repeat(Math.min(d.spice, 5)) || "Mild"} · ⏱ {d.prepMin} min{d.jain ? " · Jain" : ""}{d.allergens.length ? ` · contains ${d.allergens.join(", ")}` : ""}</div>
                {d.blockedReason && <div className="dsub" style={{ color: "#e23744" }}>Not for you: {d.blockedReason.replace(/^".*?" /, "")}</div>}
              </div>
              <div>
                {d.blockedReason ? null : qty(d.id) > 0 ? (
                  <div className="step"><button onClick={() => setQty(d.id, qty(d.id) - 1)}>−</button><span>{qty(d.id)}</span><button onClick={() => setQty(d.id, qty(d.id) + 1)}>+</button></div>
                ) : (
                  <button className="add" disabled={!open} onClick={() => setQty(d.id, 1)}>ADD</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </aside>
    </>
  );
}
