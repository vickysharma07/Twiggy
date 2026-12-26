"use client";
import { useState } from "react";
import { Call, rupee } from "@/lib/client";

export default function CartDrawer({ open, onClose, cart, setQty, call, user, onPlaced, onClear, onVerifyEmail }: { open: boolean; onClose: () => void; cart: any; setQty: (id: string, q: number) => void; call: Call; user: any; onPlaced: () => void; onClear: () => void; onVerifyEmail: () => void }) {
  const [step, setStep] = useState<"cart" | "review">("cart");
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ackMsg, setAckMsg] = useState("");
  const [needEmail, setNeedEmail] = useState(false);
  const empty = !cart || cart.empty;

  async function review() {
    setBusy(true); setErr(""); setAckMsg("");
    try { setPreview(await call("/api/orders/preview", "POST")); setStep("review"); }
    catch (e: any) { setErr(e.message); setNeedEmail(e.code === "EMAIL_VERIFICATION_REQUIRED"); }
    setBusy(false);
  }
  async function place(ack = false) {
    setBusy(true); setErr("");
    try {
      await call("/api/orders", "POST", { confirmationId: preview.confirmationId, acknowledgeHighValue: ack, acknowledgeOverBudget: ack });
      setStep("cart"); setPreview(null); setAckMsg("");
      onPlaced();
    } catch (e: any) {
      if (e.code === "HIGH_VALUE_ACK_REQUIRED" || e.code === "OVER_BUDGET_ACK_REQUIRED") setAckMsg(e.message);
      else if (e.code === "CONFIRMATION_EXPIRED" || e.code === "CART_CHANGED") { setErr("Your cart changed or the preview expired. Please review again."); setStep("cart"); }
      else setErr(e.message);
    }
    setBusy(false);
  }

  return (
    <>
      {open && <div className="overlay" onClick={onClose} />}
      <aside className={"drawer" + (open ? " open" : "")}>
        <div className="dh"><span>{step === "review" ? "Review your order" : "Your cart"}</span><button className="x" onClick={onClose}>×</button></div>
        <div className="db">
          {empty ? <div className="dsub" style={{ textAlign: "center", marginTop: 60 }}>🛒<br />Your cart is empty.<br />Add something tasty!</div> : (
            <>
              <b>{cart.restaurant?.name}</b>
              {(step === "review" ? preview?.lines ?? [] : cart.lines).map((l: any) => (
                <div className="line" key={l.dishId}>
                  <span>{l.name}</span>
                  {step === "cart" ? (
                    <span className="step"><button onClick={() => setQty(l.dishId, l.qty - 1)}>−</button><span>{l.qty}</span><button onClick={() => setQty(l.dishId, l.qty + 1)}>+</button></span>
                  ) : <span>{l.qty}×</span>}
                  <span style={{ minWidth: 60, textAlign: "right" }}>{rupee(l.price * l.qty)}</span>
                </div>
              ))}
              <div className="total"><span>Total</span><span>{rupee((step === "review" ? preview?.total : cart.total) ?? 0)}</span></div>
              <div className="dsub">Estimated delivery ~{cart.etaMin} min · to {user.address || user.city}</div>
              {cart.overBudget && <div className="warn">This is above your budget of {rupee(user.budget)}. You can still order, we will ask you to confirm.</div>}
              {cart.needsHighValueAck && <div className="warn">Orders above ₹2,000 need an extra confirmation.</div>}
              {cart.warnings?.map((w: string) => <div className="err" key={w}>{w}</div>)}
              {ackMsg && <div className="warn"><b>Please confirm:</b> {ackMsg.replace(/Ask the user.*$/, "")}</div>}
              {err && <div className="err">{err}{needEmail && <div><button className="btn primary" style={{ marginTop: 8 }} onClick={onVerifyEmail}>Verify email</button></div>}</div>}
            </>
          )}
        </div>
        {!empty && (
          <div className="df" style={{ display: "grid", gap: 8 }}>
            {step === "cart" ? (
              <>
                <button className="btn primary full" disabled={busy} onClick={review}>Review order · {rupee(cart.total)}</button>
                <button className="btn full" onClick={onClear}>Clear cart</button>
              </>
            ) : ackMsg ? (
              <>
                <button className="btn primary full" disabled={busy} onClick={() => place(true)}>Yes, place the {rupee(preview?.total ?? 0)} order</button>
                <button className="btn full" onClick={() => { setAckMsg(""); setStep("cart"); }}>Go back</button>
              </>
            ) : (
              <>
                <button className="btn primary full" disabled={busy} onClick={() => place(false)}>Confirm and place order · {rupee(preview?.total ?? 0)}</button>
                <button className="btn full" onClick={() => setStep("cart")}>Edit cart</button>
              </>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
