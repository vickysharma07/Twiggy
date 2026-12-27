// All business operations. REST routes, MCP tools and the agent call ONLY these.
import { and, desc, eq, ilike, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { DomainError } from "./errors";
import { notifyOrderPlaced } from "@/lib/ordermail";
import { paygrid, paygridEnabled } from "@/lib/paygrid";
import { cartHash, checkDish, etaMin as calcEta, haversineKm, HIGH_VALUE, PREVIEW_TTL_MS, sanitizeText, statusAt } from "./rules";

export type User = typeof t.users.$inferSelect;
type Dish = typeof t.dishes.$inferSelect;
type Rest = typeof t.restaurants.$inferSelect;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = <T extends { description: string }>(x: T): T => ({ ...x, description: sanitizeText(x.description) });
const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

export function km(user: User, r: Rest, c?: { lat: number; lng: number }) {
  if (user.lat != null && user.lng != null) return haversineKm(user.lat, user.lng, r.lat, r.lng);
  return c ? haversineKm(c.lat, c.lng, r.lat, r.lng) : 3;
}
export async function centroid(city: string) {
  const rs = await db.select({ lat: t.restaurants.lat, lng: t.restaurants.lng }).from(t.restaurants).where(ilike(t.restaurants.city, city));
  return { lat: avg(rs.map((r) => r.lat)), lng: avg(rs.map((r) => r.lng)) };
}

/* ---------- search / menu ---------- */
export interface SearchFilters {
  query?: string; cuisine?: string; city?: string; veg?: boolean; maxPrice?: number; minRating?: number;
  maxEtaMin?: number; minSpice?: number; maxSpice?: number; includeClosed?: boolean; limit?: number;
}
export async function searchRestaurants(user: User, f: SearchFilters = {}) {
  const city = f.city ?? user.city;
  let rs = await db.select().from(t.restaurants).where(city ? ilike(t.restaurants.city, city) : undefined);
  if (!rs.length && city) {
    const all = await db.selectDistinct({ city: t.restaurants.city }).from(t.restaurants);
    throw new DomainError("UNKNOWN_CITY", `No restaurants in "${city}". Available cities: ${all.map((x) => x.city).join(", ")}. Ask the user which city, or tell them to update their profile city.`);
  }
  const c = { lat: avg(rs.map((r) => r.lat)), lng: avg(rs.map((r) => r.lng)) };
  if (!f.includeClosed) rs = rs.filter((r) => r.isOpen);
  if (f.cuisine) rs = rs.filter((r) => r.cuisines.some((x) => x.toLowerCase().includes(f.cuisine!.toLowerCase())));
  if (f.minRating != null) rs = rs.filter((r) => r.rating >= f.minRating!);
  if (!rs.length) return [];
  const ds = await db.select().from(t.dishes).where(inArray(t.dishes.restaurantId, rs.map((r) => r.id)));
  const words = (s: string) => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((w) => w.replace(/s$/, ""));
  const qt = f.query ? words(f.query) : [];
  const ok = (d: Dish, r: Rest) =>
    !checkDish(user, d) &&
    (!f.veg || d.diet === "veg") &&
    (f.maxPrice == null || d.price <= f.maxPrice) &&
    (f.minSpice == null || d.spice >= f.minSpice) &&
    (f.maxSpice == null || d.spice <= f.maxSpice) &&
    (!qt.length || ((h) => qt.every((x) => h.has(x)))(new Set(words(`${r.name} ${d.name} ${d.description} ${d.cuisine}`))));
  const out = [];
  for (const r of rs) {
    const m = ds.filter((d) => d.restaurantId === r.id && ok(d, r));
    if (!m.length) continue;
    const dist = km(user, r, c);
    const eta = calcEta(Math.min(...m.map((d) => d.prepMin)), dist);
    if (f.maxEtaMin != null && eta > f.maxEtaMin) continue;
    out.push({
      id: r.id, name: r.name, cuisines: r.cuisines, rating: r.rating, isOpen: r.isOpen,
      etaMin: eta, distanceKm: Math.round(dist * 10) / 10, description: sanitizeText(r.description),
      dishes: m.sort((a, b) => b.rating - a.rating).slice(0, 3).map(pubDish),
    });
  }
  return out.sort((a, b) => b.rating - a.rating).slice(0, f.limit ?? 5);
}
const pubDish = (d: Dish) => ({
  id: d.id, name: d.name, price: d.price, diet: d.diet, spice: d.spice, jain: d.jain,
  allergens: d.allergens, prepMin: d.prepMin, rating: d.rating, description: sanitizeText(d.description),
});

export async function getMenu(user: User, restaurantId: string) {
  const [r] = await db.select().from(t.restaurants).where(eq(t.restaurants.id, restaurantId));
  if (!r) throw new DomainError("NOT_FOUND", "Restaurant not found");
  const ds = await db.select().from(t.dishes).where(eq(t.dishes.restaurantId, restaurantId));
  return {
    restaurant: { id: r.id, name: r.name, cuisines: r.cuisines, rating: r.rating, isOpen: r.isOpen, description: sanitizeText(r.description) },
    dishes: ds.map((d) => ({ ...pubDish(d), blockedReason: checkDish(user, d) })),
  };
}

/* ---------- cart ---------- */
const getCart = async (userId: string) => (await db.select().from(t.carts).where(eq(t.carts.userId, userId)))[0];

export async function clearCart(user: User) {
  await db.delete(t.carts).where(eq(t.carts.userId, user.id));
  return viewCart(user);
}

export async function addToCart(user: User, dishId: string, quantity: number, mode: "add" | "set" = "add", clearExisting = false) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) throw new DomainError("BAD_QUANTITY", "quantity must be an integer 0-20");
  const [d] = await db.select().from(t.dishes).where(eq(t.dishes.id, dishId));
  if (!d) throw new DomainError("NOT_FOUND", "Dish not found");
  const [r] = await db.select().from(t.restaurants).where(eq(t.restaurants.id, d.restaurantId));
  if (!r?.isOpen) throw new DomainError("RESTAURANT_CLOSED", `${r?.name ?? "Restaurant"} is closed`);
  const v = checkDish(user, d);
  if (v && quantity > 0) throw new DomainError("GUARDRAIL", v);
  let cart = await getCart(user.id);
  if (cart && cart.items.length && cart.restaurantId !== d.restaurantId) {
    if (!clearExisting) throw new DomainError("DIFFERENT_RESTAURANT", "Cart has items from another restaurant. Ask the user, then retry with clear_existing=true.");
    cart = null as unknown as typeof cart;
  }
  const items = cart?.items.map((i) => ({ ...i })) ?? [];
  const cur = items.find((i) => i.dishId === dishId);
  const qty = mode === "set" ? quantity : (cur?.qty ?? 0) + quantity;
  if (qty > 20) throw new DomainError("BAD_QUANTITY", "max 20 per dish");
  const next = items.filter((i) => i.dishId !== dishId);
  if (qty > 0) next.push({ dishId, qty });
  if (!next.length) await db.delete(t.carts).where(eq(t.carts.userId, user.id));
  else
    await db.insert(t.carts).values({ userId: user.id, restaurantId: d.restaurantId, items: next })
      .onConflictDoUpdate({ target: t.carts.userId, set: { restaurantId: d.restaurantId, items: next } });
  return viewCart(user);
}

export async function viewCart(user: User) {
  const c = await getCart(user.id);
  const empty = { empty: true, restaurant: null, lines: [] as { dishId: string; name: string; price: number; qty: number }[], total: 0, etaMin: 0, overBudget: false, needsHighValueAck: false, warnings: [] as string[] };
  if (!c || !c.items.length) return empty;
  const [r] = await db.select().from(t.restaurants).where(eq(t.restaurants.id, c.restaurantId));
  const ds = await db.select().from(t.dishes).where(inArray(t.dishes.id, c.items.map((i) => i.dishId)));
  const lines = [], warnings: string[] = [];
  for (const i of c.items) {
    const d = ds.find((x) => x.id === i.dishId);
    if (!d) continue;
    lines.push({ dishId: d.id, name: d.name, price: d.price, qty: i.qty });
    const v = checkDish(user, d);
    if (v) warnings.push(v);
  }
  const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const prep = Math.max(...ds.map((d) => d.prepMin));
  return {
    empty: false,
    restaurant: { id: r.id, name: r.name, isOpen: r.isOpen },
    lines, total,
    etaMin: calcEta(prep, km(user, r, await centroid(r.city))),
    overBudget: user.budget > 0 && total > user.budget,
    needsHighValueAck: total > HIGH_VALUE,
    warnings,
  };
}

/* ---------- orders ---------- */
const requireVerifiedEmail = (user: User) => {
  if (!user.email || !user.emailVerifiedAt) throw new DomainError("EMAIL_VERIFICATION_REQUIRED", "Add and verify your email in Profile before placing an order. (Tell the user; do not retry.)");
};

export async function previewOrder(user: User) {
  requireVerifiedEmail(user);
  const v = await viewCart(user);
  const cart = await getCart(user.id);
  if (v.empty || !v.restaurant || !cart) throw new DomainError("EMPTY_CART", "Cart is empty");
  if (!v.restaurant.isOpen) throw new DomainError("RESTAURANT_CLOSED", `${v.restaurant.name} is closed`);
  if (v.warnings.length) throw new DomainError("GUARDRAIL", v.warnings.join("; "));
  const [p] = await db.insert(t.previews).values({
    userId: user.id, cartHash: cartHash(cart.restaurantId, cart.items), total: v.total,
    expiresAt: new Date(Date.now() + PREVIEW_TTL_MS),
  }).returning();
  return { ...v, confirmationId: p.id, expiresAt: p.expiresAt.toISOString(), requiresHighValueAck: v.total > HIGH_VALUE };
}

export async function placeOrder(user: User, confirmationId: string, ackHighValue = false, ackOverBudget = false) {
  requireVerifiedEmail(user);
  if (!UUID.test(confirmationId ?? "")) throw new DomainError("INVALID_CONFIRMATION", "Invalid confirmation id. Call preview_order first.");
  const [p] = await db.select().from(t.previews).where(and(eq(t.previews.id, confirmationId), eq(t.previews.userId, user.id)));
  if (!p) throw new DomainError("INVALID_CONFIRMATION", "Unknown confirmation id. Call preview_order first.");
  if (p.usedAt) throw new DomainError("INVALID_CONFIRMATION", "Confirmation id already used");
  if (p.expiresAt.getTime() < Date.now()) throw new DomainError("CONFIRMATION_EXPIRED", "Confirmation expired. Call preview_order again.");
  const cart = await getCart(user.id);
  if (!cart || cartHash(cart.restaurantId, cart.items) !== p.cartHash) throw new DomainError("CART_CHANGED", "Cart changed since preview. Call preview_order again.");
  const v = await viewCart(user);
  if (!v.restaurant?.isOpen) throw new DomainError("RESTAURANT_CLOSED", "Restaurant is closed");
  if (v.warnings.length) throw new DomainError("GUARDRAIL", v.warnings.join("; "));
  if (v.total > HIGH_VALUE && !ackHighValue) throw new DomainError("HIGH_VALUE_ACK_REQUIRED", `Order is above ₹${HIGH_VALUE}. Ask the user to confirm the amount, then retry with acknowledge_high_value=true.`);
  if (v.overBudget && !ackOverBudget) throw new DomainError("OVER_BUDGET_ACK_REQUIRED", `Order total ₹${v.total} is above the user's budget ₹${user.budget}. Ask the user to confirm the amount, then retry with acknowledge_over_budget=true.`);
  // atomically claim the confirmation id (single use)
  const claimed = await db.update(t.previews).set({ usedAt: new Date() })
    .where(and(eq(t.previews.id, p.id), isNull(t.previews.usedAt))).returning();
  if (!claimed.length) throw new DomainError("INVALID_CONFIRMATION", "Confirmation id already used");
  const [o] = await db.insert(t.orders).values({
    userId: user.id, restaurantId: v.restaurant.id, restaurantName: v.restaurant.name,
    items: v.lines, total: v.total, etaMin: v.etaMin, paymentStatus: paygridEnabled() ? "PENDING" : "NONE",
  }).returning();
  await db.delete(t.carts).where(eq(t.carts.userId, user.id));
  if (o.paymentStatus !== "PENDING") await notifyOrderPlaced(user, o); // after commit; swallowed errors, so the order is never affected
  return orderView(o);
}

const orderView = (o: typeof t.orders.$inferSelect) => {
  const status = !o.cancelledAt && o.paymentStatus === "PENDING" ? "PENDING_PAYMENT" : statusAt(o);
  const remaining = status === "PENDING_PAYMENT" ? o.etaMin : status === "DELIVERED" || status === "CANCELLED" ? 0
    : Math.max(0, Math.ceil(o.etaMin - ((Date.now() - o.placedAt.getTime()) / 60000) * Number(process.env.SIM_SPEED ?? 20)));
  return {
    orderId: o.id, status, restaurantId: o.restaurantId, restaurantName: o.restaurantName,
    items: o.items, total: o.total, etaMin: o.etaMin, remainingMin: remaining, placedAt: o.placedAt.toISOString(),
  };
};

type Order = typeof t.orders.$inferSelect;

async function refund(o: Order) {
  await paygrid("/v1/refunds", { payment_id: o.paymentId, amount_minor: o.total * 100 }, `${o.id}:refund`);
  await db.update(t.orders).set({ paymentStatus: "REFUNDED" }).where(eq(t.orders.id, o.id));
}

/** Trusts only PayGrid's server-side record, never the browser or the webhook body. */
async function syncPayment(o: Order): Promise<Order> {
  if (o.paymentStatus !== "PENDING" || !o.paymentId) return o;
  try {
    const p = await paygrid(`/v1/payments/${o.paymentId}`);
    if (p.status !== "SUCCEEDED" || p.order_id !== o.id || p.amount_minor !== o.total * 100 || p.currency !== "INR") return o;
    // delivery timer starts at payment time; the WHERE makes this happen once
    const [u] = await db.update(t.orders).set({ paymentStatus: "PAID", placedAt: new Date() })
      .where(and(eq(t.orders.id, o.id), eq(t.orders.paymentStatus, "PENDING"))).returning();
    if (!u) return (await db.select().from(t.orders).where(eq(t.orders.id, o.id)))[0];
    if (u.cancelledAt) { await refund(u); return { ...u, paymentStatus: "REFUNDED" }; }
    const [user] = await db.select().from(t.users).where(eq(t.users.id, u.userId));
    if (user) await notifyOrderPlaced(user, u); // confirmation email only once paid
    return u;
  } catch (e) {
    console.error("payment sync failed", e);
    return o;
  }
}

export async function startPayment(user: User, orderId: string) {
  const o = await syncPayment(await findOrder(user, orderId));
  if (o.cancelledAt || o.paymentStatus !== "PENDING") throw new DomainError("CONFLICT", "Order is not awaiting payment");
  if (o.paymentId) {
    const old = await paygrid(`/v1/payments/${o.paymentId}`);
    if (old.status === "CREATED") return checkout(old.session_id);
    if (!["FAILED", "BLOCKED", "CANCELLED"].includes(old.status)) throw new DomainError("CONFLICT", `Payment is ${old.status}; please wait`);
  }
  const p = await paygrid("/v1/payments", { amount_minor: o.total * 100, currency: "INR", order_id: o.id, payment_method: "mock_bank" }, `${o.id}:${o.paymentId ?? "first"}`);
  await db.update(t.orders).set({ paymentId: p.payment_id }).where(eq(t.orders.id, o.id));
  return checkout(p.session_id);
}
const checkout = (sessionId: string) => ({
  sessionId, key: process.env.PAYGRID_PUBLISHABLE_KEY!,
  sdkUrl: `${process.env.PAYGRID_CHECKOUT_URL ?? "http://localhost:5173"}/paygrid.js`,
});

/** Switch an unpaid order to cash on delivery. */
export async function payOnDelivery(user: User, orderId: string) {
  const o = await syncPayment(await findOrder(user, orderId));
  if (o.cancelledAt || o.paymentStatus !== "PENDING") throw new DomainError("CONFLICT", "Order is not awaiting payment");
  if (o.paymentId) {
    // close any open online payment first, so the customer can't be charged and also pay cash
    const p = await paygrid(`/v1/payments/${o.paymentId}`);
    if (p.status === "CREATED") await paygrid(`/v1/payments/${o.paymentId}/cancel`, {});
    else if (!["FAILED", "BLOCKED", "CANCELLED"].includes(p.status)) throw new DomainError("CONFLICT", `Online payment is ${p.status}; please wait`);
  }
  const [u] = await db.update(t.orders).set({ paymentStatus: "NONE", placedAt: new Date() })
    .where(and(eq(t.orders.id, o.id), eq(t.orders.paymentStatus, "PENDING"))).returning();
  if (!u) throw new DomainError("CONFLICT", "Order is not awaiting payment");
  await notifyOrderPlaced(user, u);
  return orderView(u);
}

/** Webhook entry point. */
export async function syncByPaymentId(paymentId: string) {
  const [o] = await db.select().from(t.orders).where(eq(t.orders.paymentId, paymentId));
  if (o) await syncPayment(o);
}

async function findOrder(user: User, orderId?: string) {
  if (orderId && !UUID.test(orderId)) throw new DomainError("NOT_FOUND", "Order not found");
  const [o] = await db.select().from(t.orders)
    .where(orderId ? and(eq(t.orders.id, orderId), eq(t.orders.userId, user.id)) : eq(t.orders.userId, user.id))
    .orderBy(desc(t.orders.placedAt)).limit(1);
  if (!o) throw new DomainError("NOT_FOUND", "Order not found");
  return o;
}
export async function trackOrder(user: User, orderId?: string) {
  return orderView(await syncPayment(await findOrder(user, orderId)));
}
export async function listOrders(user: User) {
  const os = await db.select().from(t.orders).where(eq(t.orders.userId, user.id)).orderBy(desc(t.orders.placedAt)).limit(50);
  return (await Promise.all(os.map(syncPayment))).map(orderView);
}
export async function cancelOrder(user: User, orderId: string) {
  const o = await syncPayment(await findOrder(user, orderId));
  const s = orderView(o).status;
  if (s === "CANCELLED") return orderView(o);
  if (s !== "PENDING_PAYMENT" && s !== "PLACED" && s !== "ACCEPTED") throw new DomainError("CANNOT_CANCEL", `Order is ${s}; it can only be cancelled before PREPARING`);
  if (o.paymentStatus === "PAID") await refund(o);
  const [u] = await db.update(t.orders).set({ cancelledAt: new Date() }).where(eq(t.orders.id, o.id)).returning();
  return orderView(u);
}

/** Top past restaurants/items, for "your usual from X?" (G2). */
export async function usualOrders(user: User) {
  const os = await db.select().from(t.orders).where(eq(t.orders.userId, user.id)).orderBy(desc(t.orders.placedAt)).limit(30);
  const m = new Map<string, { restaurant: string; n: number; items: Set<string> }>();
  for (const o of os) {
    if (o.cancelledAt) continue;
    const e = m.get(o.restaurantId) ?? { restaurant: o.restaurantName, n: 0, items: new Set<string>() };
    e.n++;
    o.items.forEach((i) => e.items.add(i.name));
    m.set(o.restaurantId, e);
  }
  return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 3).map((e) => ({ restaurant: e.restaurant, orders: e.n, items: [...e.items].slice(0, 4) }));
}
