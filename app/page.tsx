"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Auth from "@/components/Auth";
import Brand from "@/components/Brand";
import CartDrawer from "@/components/CartDrawer";
import DishCard, { type Card } from "@/components/DishCard";
import Genie from "@/components/Genie";
import Orders from "@/components/Orders";
import Photo from "@/components/Photo";
import ProfileModal from "@/components/ProfileModal";
import RestaurantView from "@/components/RestaurantView";
import { CITIES, CUISINES, DIET_LABEL, STAGE_LABEL, TERMINAL, THUMB, makeCall, rupee } from "@/lib/client";

type View = "home" | "orders" | "favorites" | "list" | "offers";
const NONE = { restaurants: new Set<string>(), dishes: new Set<string>() };

export default function App() {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [cart, setCart] = useState<any>(null);
  const [orders, setOrders] = useState<any[]>([]);
  const [feed, setFeed] = useState<any>(null);
  const [favs, setFavs] = useState(NONE);
  const [favData, setFavData] = useState<any>(null);
  const [view, setView] = useState<View>("home");
  const [list, setList] = useState<{ title: string; subtitle?: string; cards: Card[] } | null>(null);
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
  const [seed, setSeed] = useState<{ text: string; n: number } | null>(null);
  const [ask, setAsk] = useState("");
  const [profileOpen, setProfileOpen] = useState<false | "email" | true>(false);
  const [toast, setToast] = useState("");
  const allRef = useRef<HTMLDivElement>(null);

  const call = useMemo(() => (token ? makeCall(token) : null), [token]);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3200); };

  useEffect(() => { const t = localStorage.getItem("tw_token"); if (t) boot(t); else setReady(true); }, []);
  async function boot(t: string) {
    try {
      const c = makeCall(t);
      const u = await c("/api/auth/me");
      setToken(t); setUser(u);
      const [ct, os] = await Promise.all([c("/api/cart"), c("/api/orders")]);
      setCart(ct); setOrders(os.orders);
      if (!u.city) setProfileOpen(true);
    } catch { localStorage.removeItem("tw_token"); setToken(null); }
    setReady(true);
  }
  const refreshOrders = () => call?.("/api/orders").then((j) => setOrders(j.orders)).catch(() => {});
  const loadFeed = () => call?.("/api/home").then(setFeed).catch(() => setFeed({ quickPicks: [], popularNearby: [], orderAgain: [], deals: [] }));
  const loadFavs = () => call?.("/api/favorites").then((j) => { setFavData(j); setFavs({ restaurants: new Set(j.ids.restaurants), dishes: new Set(j.ids.dishes) }); }).catch(() => {});
  useEffect(() => { if (call && user) { loadFeed(); loadFavs(); } }, [call, user?.city, user?.diet, user?.budget, user?.allergens?.join()]);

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
  useEffect(() => { if (!call || !active.length) return; const h = setInterval(refreshOrders, 3000); return () => clearInterval(h); }, [call, active.length]);

  async function setQty(dishId: string, quantity: number, clear = false): Promise<void> {
    if (!call) return;
    try { setCart(await call("/api/cart", "POST", { dishId, quantity: Math.max(0, quantity), mode: "set", clearExisting: clear })); }
    catch (e: any) {
      if (e.code === "DIFFERENT_RESTAURANT" && !clear && window.confirm("Your cart has items from another restaurant. Clear it and add this dish?")) return setQty(dishId, quantity, true);
      flash(e.message);
    }
  }
  const qtyOf = (id: string) => cart?.lines?.find((l: any) => l.dishId === id)?.qty ?? 0;
  const clearCart = async () => { if (call) setCart(await call("/api/cart", "DELETE")); };
  const cod = async (id: string) => {
    try { await call!(`/api/orders/${id}/cod`, "POST"); flash("Order placed. Pay on delivery."); }
    catch (e: any) { flash(e.message); }
    refreshOrders();
  };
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
  async function logout() { try { await call?.("/api/auth/logout", "POST"); } catch {} localStorage.removeItem("tw_token"); setToken(null); setUser(null); setCart(null); setOrders([]); setFeed(null); setFavs(NONE); setProfileOpen(false); setView("home"); }
  async function toggleFav(kind: "restaurant" | "dish", id: string) {
    const set = kind === "restaurant" ? favs.restaurants : favs.dishes, on = !set.has(id);
    const next = { restaurants: new Set(favs.restaurants), dishes: new Set(favs.dishes) };
    (kind === "restaurant" ? next.restaurants : next.dishes)[on ? "add" : "delete"](id);
    setFavs(next);
    try { await call!(on ? "/api/favorites" : `/api/favorites?kind=${kind}&id=${encodeURIComponent(id)}`, on ? "POST" : "DELETE", on ? { kind, id } : undefined); if (view === "favorites") loadFavs(); }
    catch (e: any) { setFavs(favs); flash(e.message); }
  }
  async function changeCity(city: string) {
    try { setUser(await call!("/api/auth/me", "PATCH", { city })); } catch (e: any) { flash(e.message); }
  }
  const openRest = (id: string, name?: string) => { setSel(rests.find((r) => r.id === id) ?? { id, name, cuisines: [] }); setCartOpen(false); setGenieOpen(false); };
  const askGenie = (text: string) => { if (!text.trim()) return; setSeed({ text, n: Date.now() }); setGenieOpen(true); setCartOpen(false); setSel(null); setAsk(""); };
  const showList = (title: string, subtitle: string, cards: Card[]) => { setList({ title, subtitle, cards }); setView("list"); window.scrollTo(0, 0); };
  const pickCuisine = (c: string) => { setCuisine(c); setVeg(c === "Pure Veg"); if (c === "Pure Veg") setCuisine(""); setView("home"); setTimeout(() => allRef.current?.scrollIntoView({ behavior: "smooth" }), 50); };

  if (!ready) return null;
  if (!token || !user || !call) return <Auth onAuthed={boot} />;
  const count = cart?.lines?.reduce((s: number, l: any) => s + l.qty, 0) ?? 0;
  const ao = active[0];
  const dc = (c: Card) => <DishCard key={c.dishId} c={c} qty={qtyOf(c.dishId)} fav={favs.dishes.has(c.dishId)} onFav={() => toggleFav("dish", c.dishId)} onSet={(n) => setQty(c.dishId, n)} onOpen={() => openRest(c.restaurantId, c.restaurantName)} />;
  const panel = ({ cls, title, sub, cards, empty }: { cls: string; title: string; sub: string; cards: Card[]; empty: string }) => (
    <section key={cls} className={"panel " + cls}>
      <div className="panel-h"><div><h3>{title}</h3><p>{sub}</p></div>{cards.length > 0 && <a onClick={() => showList(title, sub, cards)}>View all →</a>}</div>
      {cards.length ? <div className="hrow">{cards.map(dc)}</div> : <div className="dsub" style={{ padding: "14px 4px" }}>{empty}</div>}
    </section>
  );
  const navLink = (v: View, label: string) => <button key={v} className={"navl" + (view === v ? " on" : "")} onClick={() => { setView(v); if (v === "favorites") loadFavs(); }}>{label}</button>;

  return (
    <>
      <header className="nav">
        <div className="nav-in">
          <Brand onClick={() => setView("home")} />
          <select className="loc" aria-label="Delivery city" value={user.city} onChange={(e) => changeCity(e.target.value)}>
            {!user.city && <option value="">Select city</option>}{CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <form className="searchbox" role="search" onSubmit={(e) => { e.preventDefault(); setView("home"); (document.activeElement as HTMLElement | null)?.blur(); setTimeout(() => allRef.current?.scrollIntoView({ behavior: "smooth" }), 80); }}><button type="submit" className="sbtn" aria-label="Search">🔍</button><input type="search" enterKeyHint="search" placeholder="Search for restaurants or dishes" value={q} onChange={(e) => { setQ(e.target.value); setView("home"); }} /></form>
          {navLink("home", "Explore")}
          {navLink("offers", "Offers")}
          {navLink("favorites", "♡ Favorites")}
          <button className={"navl" + (view === "orders" ? " on" : "")} onClick={() => setView("orders")}>Orders{active.length ? ` (${active.length})` : ""}</button>
          <button className="navl cartb" onClick={() => { setCartOpen(true); setGenieOpen(false); }}>🛒 Cart{count > 0 && <span className="badge">{count}</span>}</button>
          <button className="avatar" aria-label="Profile" onClick={() => setProfileOpen(true)}>{(user.name || user.email || user.phone || "?")[0].toUpperCase()}</button>
        </div>
      </header>

      {view === "orders" && <Orders orders={orders} onCancel={cancel} onPay={pay} onCod={cod} onBack={() => setView("home")} />}
      {view === "list" && list && (
        <div className="wrap"><button className="btn" onClick={() => setView("home")}>← Back</button><h2>{list.title}</h2><p className="dsub">{list.subtitle}</p><div className="cgrid">{list.cards.map(dc)}</div></div>
      )}
      {view === "offers" && (
        <div className="wrap">
          <h2>Offers for you</h2>
          {!feed ? <div className="dsub">Loading…</div> : !feed.deals?.length ? <div className="ocard dsub">No offers in your area right now.</div> : feed.deals.map((d: any) => (
            <section className="deal" key={d.id}>
              <div className="panel-h"><div><h3>{d.title}</h3><p>{d.subtitle}</p></div><a onClick={() => showList(d.title, d.subtitle, d.dishes)}>View all →</a></div>
              <div className="hrow">{d.dishes.map(dc)}</div>
            </section>
          ))}
        </div>
      )}
      {view === "favorites" && (
        <div className="wrap">
          <h2>Your favorites</h2>
          {!favData ? <div className="dsub">Loading…</div> : !favData.restaurants.length && !favData.dishes.length ? <div className="ocard dsub">Tap the ♡ on any dish or restaurant to save it here.</div> : (
            <>
              {favData.dishes.length > 0 && <><h3>Dishes</h3><div className="cgrid">{favData.dishes.map(dc)}</div></>}
              {favData.restaurants.length > 0 && <><h3>Restaurants</h3><div className="rgrid">{favData.restaurants.map((r: any) => (
                <div className="rcard" key={r.id} onClick={() => openRest(r.id, r.name)}><Photo cuisine={r.cuisines[0]} height={110} />
                  <button className="heart on" onClick={(e) => { e.stopPropagation(); toggleFav("restaurant", r.id); }}>♥</button>
                  <div className="rbody"><div className="rname">{r.name}</div><div className="rmeta"><span className="rate">★ {r.rating}</span><span>{r.cuisines.join(", ")}</span></div></div></div>))}</div></>}
            </>
          )}
        </div>
      )}

      {view === "home" && (
        <>
          <section className="hero2" hidden={!!q.trim()}>
            <div className="hero2-in">
              <div className="hero2-text">
                <span className="aibadge">✨ AI-Personalized Food Ordering</span>
                <h1>Find food that <em>fits you</em></h1>
                <p>Tell Genie what you're craving, your budget and preferences, and get recommendations made just for you.</p>
                <div className="askbar"><span>✨</span><input value={ask} placeholder="Try: spicy vegetarian dinner under ₹300" onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => e.key === "Enter" && askGenie(ask)} /><button onClick={() => askGenie(ask || "Suggest something I'd love for dinner")}>✨ Ask Genie</button></div>
                <div className="prefs">
                  <span className="pchip">🌿 {DIET_LABEL[user.diet]}</span>
                  <span className="pchip">🪙 {user.budget ? `Budget ${rupee(user.budget)}` : "No budget limit"}</span>
                  {user.allergens.map((a: string) => <span className="pchip" key={a}>🚫 {a}</span>)}
                  <button className="pchip btnish" onClick={() => setProfileOpen(true)}>⚙ Change preferences</button>
                </div>
              </div>
              <div className="hero2-img" style={{ backgroundImage: "url(/img/hero.jpg)" }} />
            </div>
          </section>
          <div className="wrap" style={{ paddingTop: 8 }}>
            <div className="cats" hidden={!!q.trim()}>
              <button className={"cat all" + (!cuisine && !veg ? " on" : "")} onClick={() => { setCuisine(""); setVeg(false); }}>All</button>
              {[...CUISINES, "Pure Veg"].map((c) => (
                <button key={c} className={"cat" + ((c === "Pure Veg" ? veg : cuisine === c) ? " on" : "")} onClick={() => (c === "Pure Veg" ? (setVeg(!veg), setCuisine("")) : pickCuisine(cuisine === c ? "" : c))}>
                  <img src={THUMB[c]} alt="" />{c}
                </button>
              ))}
            </div>
            {q.trim() ? null : !feed ? <div className="dsub" style={{ padding: 20 }}>Finding food for you…</div> : (
              <div className="panels">
                {panel({ cls: "p1", title: "Quick picks for you", sub: "Selected from your taste, budget and past orders.", cards: feed.quickPicks, empty: "No matches within your budget yet. Try raising it in your preferences." })}
                {panel({ cls: "p2", title: "Popular nearby", sub: "Top-rated restaurants in your area.", cards: feed.popularNearby, empty: "No restaurants found for this city." })}
                {panel({ cls: "p3", title: "Order again", sub: "Your recent favorites, just a tap away.", cards: feed.orderAgain, empty: "Your past orders will show up here." })}
              </div>
            )}
            <div id="offers" hidden={!!q.trim()}>
              {feed?.deals?.map((d: any) => (
                <section className="deal" key={d.id}>
                  <div className="panel-h"><div><h3>{d.title}</h3><p>{d.subtitle}</p></div><a onClick={() => showList(d.title, d.subtitle, d.dishes)}>View all →</a></div>
                  <div className="hrow">{d.dishes.map(dc)}</div>
                </section>
              ))}
            </div>
            <div ref={allRef} style={{ scrollMarginTop: 80 }}>
              <h3 style={{ margin: "22px 0 8px" }}>{q.trim() ? `Results for “${q.trim()}”` : "All restaurants"}{cuisine ? ` · ${cuisine}` : ""}</h3>
              <div className="chips">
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
                  <div className="rcard" key={r.id} onClick={() => openRest(r.id)}>
                    <Photo cuisine={r.cuisines[0]} height={120} />
                    <button className={"heart" + (favs.restaurants.has(r.id) ? " on" : "")} aria-label="Favorite" onClick={(e) => { e.stopPropagation(); toggleFav("restaurant", r.id); }}>{favs.restaurants.has(r.id) ? "♥" : "♡"}</button>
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
          </div>
        </>
      )}

      {sel && <RestaurantView pre={sel} call={call} cart={cart} setQty={setQty} onClose={() => setSel(null)} />}
      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} cart={cart} setQty={setQty} call={call} user={user} onClear={clearCart}
        onVerifyEmail={() => { setCartOpen(false); setProfileOpen("email"); }}
        onPlaced={() => { setCartOpen(false); setSel(null); clearCart(); refreshOrders(); loadFeed(); setView("orders"); flash("Order created! Complete the payment below."); }} />
      <Genie token={token} open={genieOpen} seed={seed} onClose={() => setGenieOpen(false)} onCart={setCart} onOrder={() => { refreshOrders(); loadFeed(); flash("Order created via Genie. Pay from the Orders page."); }} />
      {!genieOpen && <button className="fab" onClick={() => { setGenieOpen(true); setCartOpen(false); setSel(null); }}>✨ Ask Genie</button>}
      {ao && view !== "orders" && <div className="banner" onClick={() => setView("orders")}>🛵 {ao.restaurantName} · {STAGE_LABEL[ao.status]}{ao.remainingMin ? ` · ~${ao.remainingMin} min` : ""}</div>}
      {toast && <div className="toast">{toast}</div>}
      {profileOpen && <ProfileModal user={user} call={call} focus={profileOpen === "email" ? "email" : undefined} onClose={() => setProfileOpen(false)} onLogout={logout} onSaved={(u, m) => { setUser(u); if (m) flash(m); }} />}
    </>
  );
}
