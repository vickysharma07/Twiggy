"use client";
import { STAGES, STAGE_LABEL, TERMINAL, rupee } from "@/lib/client";

export default function Orders({ orders, onCancel, onBack, onPay, onCod }: { orders: any[]; onCancel: (id: string) => void; onBack: () => void; onPay: (id: string) => void; onCod: (id: string) => void }) {
  const sorted = [...orders].sort((a, b) => Number(TERMINAL.includes(a.status)) - Number(TERMINAL.includes(b.status)) || +new Date(b.placedAt) - +new Date(a.placedAt));
  return (
    <div className="wrap">
      <button className="btn" onClick={onBack}>← Back to restaurants</button>
      <h2>Your orders</h2>
      {!sorted.length && <div className="ocard dsub">No orders yet. Pick something delicious!</div>}
      {sorted.map((o) => {
        const idx = STAGES.indexOf(o.status);
        return (
          <div className="ocard" key={o.orderId}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <div>
                <b>{o.restaurantName}</b>
                <div className="dsub">{new Date(o.placedAt).toLocaleString()} · #{o.orderId.slice(0, 8)}</div>
              </div>
              <b>{rupee(o.total)}</b>
            </div>
            <div className="dsub" style={{ margin: "8px 0" }}>{o.items.map((i: any) => `${i.qty}× ${i.name}`).join(", ")}</div>
            {o.status === "PENDING_PAYMENT" ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button className="btn primary" onClick={() => onPay(o.orderId)}>Pay {rupee(o.total)} with PayGrid</button><button className="btn" onClick={() => onCod(o.orderId)}>Pay on delivery</button></div> : o.status === "CANCELLED" ? <div className="cancelled">Order cancelled</div> : (
              <>
                <div className="stepper">
                  {STAGES.map((s, i) => <div key={s} className={"stg" + (i <= idx ? " done" : "") + (i === idx ? " cur" : "")}><i />{STAGE_LABEL[s]}</div>)}
                </div>
                <div className="dsub">{o.status === "DELIVERED" ? "Delivered. Enjoy your meal! 🎉" : `Arriving in ~${o.remainingMin} min`}</div>
              </>
            )}
            {(o.status === "PENDING_PAYMENT" || o.status === "PLACED" || o.status === "ACCEPTED") && <button className="btn" style={{ marginTop: 10 }} onClick={() => onCancel(o.orderId)}>Cancel order</button>}
          </div>
        );
      })}
    </div>
  );
}
