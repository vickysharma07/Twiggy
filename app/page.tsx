"use client";
import { useEffect, useMemo, useState } from "react";
import Auth from "@/components/Auth";
import Genie from "@/components/Genie";
import RestaurantView from "@/components/RestaurantView";
import CartDrawer from "@/components/CartDrawer";
import Orders from "@/components/Orders";
import { ProfileFields, type PF } from "@/components/ProfileFields";
import { CUISINES, STAGE_LABEL, TERMINAL, bgFor, emojiFor, makeCall } from "@/lib/client";

export default function App() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [view, setView] = useState<"home" | "orders">("home");
  const [rests, setRests] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [rErr, setRErr] = useState("");
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [veg, setVeg] = useState(false);
  const [top, setTop] = useState(false);
  const [fast, setFast] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [genieOpen, setGenieOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [pf, setPf] = useState<PF | null>(null);
  const [toast, setToast] = useState("");

  const call = useMemo(() => (token ? makeCall(token) : null), [token]);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3000); };

  useEffect(() => { const t = localStorage.getItem("tw_token"); if (t) boot(t); else setReady(true); }, []);
  async function boot(t: string) {
    try {
      const c = makeCall(t);
      const u = await c("/api/auth/me");
      setToken(t); setUser(u);
      const [ct, os] = await Promise.all([c("/api/cart"), c("/api/orders")]);
      setCart(ct); setOrders(os.orders);
    } catch { localStorage.removeItem("tw_token"); setToken(null); }
    setReady(true);
  }
  const refreshOrders = () => call?.("/api/orders").then((j) => setOrders(j.orders)).catch(() => {});

  useEffect(() => {
    if (!call || !user) return;
    const h = setTimeout(async () => {
      setLoading(true); setRErr("");
      try {
        const p = new URLSearchParams({ limit: "100", includeClosed: openOnly ? "false" : "true" });
        if (q.trim()) p.set("q", q.trim());
        if (cuisine) p.set("cuisine", cuisine);
        if (veg) p.set("veg", "true");
        if (top) p.set("minRating", "4");
        if (fast) p.set("maxEta", "30");
        setRests((await call("/api/restaurants?" + p)).restaurants);
      } catch (e: any) { setRests([]); setRErr(e.message); }
      setLoading(false);
    }, 250);
    return () => clearTimeout(h);
  }, [call, user, q, cuisine, veg, top, fast, openOnly]);

  const active = orders.filter((o) => !TERMINAL.includes(o.status));
  useEffect(() => {
    if (!call || !active.length) return;
    const h = setInterval(refreshOrders, 3000);
    return () => clearInterval(h);
  }, [call, active.length]);

  async function setQty(dishId: string, quantity: number, clear = false): Promise<void> {
    if (!call) return;
    try { setCart(await call("/api/cart", "POST", { dishId, quantity: Math.max(0, quantity), mode: "set", clearExisting: clear })); }
    catch (e: any) {
      if (e.code === "DIFFERENT_RESTAURANT" && !clear && window.confirm("Your cart has items from another restaurant. Clear it and add this dish?")) return setQty(dishId, quantity, true);
      flash(e.message);
    }
  }
  const clearCart = async () => { if (call) setCart(await call("/api/cart", "DELETE")); };
  const pay = async (id: string) => {
    try {
      const c = await call!(`/api/orders/${id}/pay`, "POST");
      const w = window as any;
      if (!w.PayGrid) await new Promise<void>((ok, fail) => {
        const el = document.createElement("script");
        el.src = c.sdkUrl; el.onload = () => ok();
        el.onerror = () => { el.remove(); fail(new Error("PayGrid checkout could not load")); };
        document.body.appendChild(el);
      });
      new w.PayGrid({ key: c.key, paymentSessionId: c.sessionId, onClose: refreshOrders }).open();
    } catch (e: any) { flash(e.message); }
  };
  const cancel = async (id: string) => { try { await call!(`/api/orders/${id}`, "DELETE"); flash("Order cancelled"); refreshOrders(); } catch (e: any) { flash(e.message); } };
  const logout = () => { localStorage.removeItem("tw_token"); setToken(null); setUser(null); setCart(null); setOrders([]); setProfileOpen(false); };
  async function saveProfile() {
    try { setUser(await call!("/api/auth/me", "PATCH", pf)); setProfileOpen(false); flash("Profile updated"); } catch (e: any) { flash(e.message); }
  }

  if (!ready) return null;
  if (!token || !user || !call) return <Auth onAuthed={boot} />;
  const count = cart?.lines?.reduce((s: number, l: any) => s + l.qty, 0) ?? 0;
  const ao = active[0];

  return (
    <>
      <header className="hdr">
        <div className="hdr-in">
          <div className="logo" onClick={() => setView("home")}>🍴 twiggy</div>
          <div className="loc">📍 {user.city || "Pick a city"}</div>
          <input className="search" placeholder="Search for restaurants or dishes" value={q} onChange={(e) => { setQ(e.target.value); setView("home"); }} />
          <button className="hbtn" onClick={() => setView("orders")}>Orders{active.length ? ` (${active.length})` : ""}</button>
          <button className="hbtn" onClick={() => { setCartOpen(true); setGenieOpen(false); }}>🛒 Cart{count > 0 && <span className="badge">{count}</span>}</button>
          <button className="hbtn" onClick={() => { setPf({ name: user.name, address: user.address, city: user.city, diet: user.diet, allergens: user.allergens, budget: user.budget }); setProfileOpen(true); }}>👤</button>
        </div>
      </header>

      {view === "orders" ? <Orders orders={orders} onCancel={cancel} onPay={pay} onBack={() => setView("home")} /> : (
        <div className="wrap">
          <div className="hero">
            <h1>Hungry{user.name ? `, ${user.name.split(" ")[0]}` : ""}?</h1>
            <p>Restaurants delivering to {user.city}, filtered to what you can eat.</p>
            <span className="tag">🥗 {user.diet}</span>
            {user.allergens.map((a: string) => <span className="tag" key={a}>🚫 {a}</span>)}
            <span className="tag">💰 budget ₹{user.budget}</span>
          </div>
          <div className="chips">
            <button className={"chip" + (!cuisine ? " on" : "")} onClick={() => setCuisine("")}>All</button>
            {CUISINES.map((c) => <button key={c} className={"chip" + (cuisine === c ? " on" : "")} onClick={() => setCuisine(cuisine === c ? "" : c)}>{emojiFor(c)} {c}</button>)}
            <span style={{ width: 12 }} />
            <button className={"chip" + (veg ? " on" : "")} onClick={() => setVeg(!veg)}>🟢 Pure veg</button>
            <button className={"chip" + (top ? " on" : "")} onClick={() => setTop(!top)}>★ 4.0+</button>
            <button className={"chip" + (fast ? " on" : "")} onClick={() => setFast(!fast)}>⚡ Under 30 min</button>
            <button className={"chip" + (openOnly ? " on" : "")} onClick={() => setOpenOnly(!openOnly)}>Open now</button>
          </div>
          {rErr && <div className="err">{rErr}</div>}
          {loading && !rests.length && <div className="dsub">Finding restaurants…</div>}
          {!loading && !rErr && !rests.length && <div className="ocard dsub">No restaurants match. Try removing a filter.</div>}
          <div className="rgrid">
            {rests.map((r) => (
              <div className="rcard" key={r.id} onClick={() => { setSel(r); setCartOpen(false); setGenieOpen(false); }}>
                <div className="rbanner" style={{ background: bgFor(r.cuisines[0]) }}>{emojiFor(r.cuisines[0])}</div>
                <div className="rbody">
                  <div className="rname">{r.name}</div>
                  <div className="rmeta"><span className="rate">★ {r.rating}</span><span>🕒 {r.etaMin} min</span><span>{r.distanceKm} km</span></div>
                  <div className="rmeta">{r.cuisines.join(", ")}</div>
                  <div className="rdish">{r.dishes.map((d: any) => d.name).join(" · ")}</div>
                </div>
                {!r.isOpen && <div className="closed">Closed</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      {sel && <RestaurantView pre={sel} call={call} cart={cart} setQty={setQty} onClose={() => setSel(null)} />}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} cart={cart} setQty={setQty} call={call} user={user} onClear={clearCart}
        onPlaced={() => { setCartOpen(false); setSel(null); clearCart(); refreshOrders(); setView("orders"); flash("Order placed! 🎉"); }} />
      <Genie token={token} open={genieOpen} onClose={() => setGenieOpen(false)} onCart={setCart} onOrder={() => { refreshOrders(); flash("Order placed via Genie 🎉"); }} />
      {!genieOpen && <button className="fab" onClick={() => { setGenieOpen(true); setCartOpen(false); setSel(null); }}>✨ Ask Genie</button>}
      {ao && view !== "orders" && <div className="banner" onClick={() => setView("orders")}>🛵 {ao.restaurantName} · {STAGE_LABEL[ao.status]}{ao.remainingMin ? ` · ~${ao.remainingMin} min` : ""}</div>}
      {toast && <div className="toast">{toast}</div>}
      {profileOpen && pf && (
        <>
          <div className="overlay" onClick={() => setProfileOpen(false)} />
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Your profile</h3>
            <div className="form" style={{ width: "100%" }}>
              <div className="dsub">{user.email}</div>
              <ProfileFields f={pf} set={setPf} />
              <button className="btn primary full" onClick={saveProfile}>Save</button>
              <button className="btn full" onClick={logout}>Log out</button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
