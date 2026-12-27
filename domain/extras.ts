// Favorites + personalised home feed (all values come from the database; nothing is hardcoded).
import { and, desc, eq, ilike, inArray } from "drizzle-orm";
import { db } from "@/db";
import * as t from "@/db/schema";
import { DomainError } from "./errors";
import { checkDish, etaMin } from "./rules";
import { km, type User } from "./service";

type Dish = typeof t.dishes.$inferSelect;
type Rest = typeof t.restaurants.$inferSelect;
const avg = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const round1 = (n: number) => Math.round(n * 10) / 10;

export const dishCard = (user: User, d: Dish, r: Rest, c: { lat: number; lng: number }) => {
  const dist = km(user, r, c);
  return {
    dishId: d.id, name: d.name, price: d.price, diet: d.diet, spice: d.spice, rating: d.rating,
    restaurantId: r.id, restaurantName: r.name, restaurantRating: r.rating, cuisine: r.cuisines[0] ?? d.cuisine,
    etaMin: etaMin(d.prepMin, dist), distanceKm: round1(dist), isOpen: r.isOpen,
  };
};
const distinctByRestaurant = <T extends { restaurantId: string }>(list: T[], n: number) => {
  const seen = new Set<string>(), out: T[] = [];
  for (const x of list) { if (!seen.has(x.restaurantId)) { seen.add(x.restaurantId); out.push(x); } if (out.length >= n) break; }
  return out;
};

export async function homeFeed(user: User) {
  const rs = await db.select().from(t.restaurants).where(user.city ? ilike(t.restaurants.city, user.city) : undefined);
  const c = { lat: avg(rs.map((r) => r.lat)), lng: avg(rs.map((r) => r.lng)) };
  const open = rs.filter((r) => r.isOpen), byId = new Map(open.map((r) => [r.id, r]));
  if (!open.length) return { quickPicks: [], popularNearby: [], orderAgain: [], deals: [] };
  const ds = await db.select().from(t.dishes).where(inArray(t.dishes.restaurantId, open.map((r) => r.id)));
  const safe = ds.filter((d) => !checkDish(user, d)); // diet + allergens
  const past = await db.select().from(t.orders).where(eq(t.orders.userId, user.id)).orderBy(desc(t.orders.placedAt)).limit(20);
  const dishById = new Map(ds.map((d) => [d.id, d]));
  const bought = new Set<string>(), likedCuisine = new Set<string>(), recent: string[] = [];
  for (const o of past) if (!o.cancelledAt) for (const i of o.items) { bought.add(i.dishId); recent.push(i.dishId); const d = dishById.get(i.dishId); if (d) likedCuisine.add(d.cuisine); }
  const card = (d: Dish) => dishCard(user, d, byId.get(d.restaurantId)!, c);

  const quickPicks = distinctByRestaurant(
    safe.filter((d) => !user.budget || d.price <= user.budget)
      .map((d) => ({ d, s: d.rating * 2 + byId.get(d.restaurantId)!.rating + (bought.has(d.id) ? 3 : 0) + (likedCuisine.has(d.cuisine) ? 1 : 0) }))
      .sort((a, b) => b.s - a.s).map((x) => card(x.d)), 8);

  const popularNearby = [...open].sort((a, b) => b.rating - a.rating).slice(0, 12).flatMap((r) => {
    const best = safe.filter((d) => d.restaurantId === r.id).sort((a, b) => Number((!user.budget || b.price <= user.budget)) - Number((!user.budget || a.price <= user.budget)) || b.rating - a.rating)[0];
    return best ? [card(best)] : [];
  }).slice(0, 8);

  const orderAgain = [...new Set(recent)].flatMap((id) => { const d = dishById.get(id); return d && !checkDish(user, d) ? [card(d)] : []; }).slice(0, 8);

  const cards = safe.map(card);
  const byRating = (a: { rating: number }, b: { rating: number }) => b.rating - a.rating;
  const deals = [
    { id: "budget", title: "Bites under ₹150", subtitle: "Easy on the wallet, big on taste", dishes: distinctByRestaurant(cards.filter((x) => x.price <= 150).sort(byRating), 8) },
    { id: "fast", title: "Delivered in under 25 min", subtitle: "Hungry now? These arrive fast", dishes: distinctByRestaurant(cards.filter((x) => x.etaMin <= 25).sort(byRating), 8) },
    { id: "top", title: "Top-rated picks", subtitle: "Dishes rated 4.5★ and above", dishes: distinctByRestaurant(cards.filter((x) => x.rating >= 4.5).sort(byRating), 8) },
  ].filter((d) => d.dishes.length);
  return { quickPicks, popularNearby, orderAgain, deals };
}

export async function listFavorites(user: User) {
  const favs = await db.select().from(t.favorites).where(eq(t.favorites.userId, user.id)).orderBy(desc(t.favorites.createdAt));
  const rIds = favs.filter((f) => f.kind === "restaurant").map((f) => f.refId), dIds = favs.filter((f) => f.kind === "dish").map((f) => f.refId);
  const dishes = dIds.length ? await db.select().from(t.dishes).where(inArray(t.dishes.id, dIds)) : [];
  const allIds = [...new Set([...rIds, ...dishes.map((d) => d.restaurantId)])];
  const rs = allIds.length ? await db.select().from(t.restaurants).where(inArray(t.restaurants.id, allIds)) : [];
  const rById = new Map(rs.map((r) => [r.id, r])), c = { lat: avg(rs.map((r) => r.lat)), lng: avg(rs.map((r) => r.lng)) };
  return {
    ids: { restaurants: rIds, dishes: dIds },
    restaurants: rIds.flatMap((id) => { const r = rById.get(id); if (!r) return []; const dist = km(user, r, c); return [{ id: r.id, name: r.name, cuisines: r.cuisines, rating: r.rating, isOpen: r.isOpen, etaMin: etaMin(20, dist), distanceKm: round1(dist), dishes: [] as { name: string }[] }]; }),
    dishes: dishes.flatMap((d) => { const r = rById.get(d.restaurantId); return r ? [dishCard(user, d, r, c)] : []; }),
  };
}

export async function setFavorite(user: User, kind: string, refId: string, on: boolean) {
  if (kind !== "restaurant" && kind !== "dish") throw new DomainError("BAD_INPUT", "kind must be restaurant or dish");
  const table = kind === "restaurant" ? t.restaurants : t.dishes;
  if (on) {
    const [x] = await db.select({ id: table.id }).from(table).where(eq(table.id, refId));
    if (!x) throw new DomainError("NOT_FOUND", `${kind} not found`);
    await db.insert(t.favorites).values({ userId: user.id, kind, refId }).onConflictDoNothing();
  } else await db.delete(t.favorites).where(and(eq(t.favorites.userId, user.id), eq(t.favorites.kind, kind), eq(t.favorites.refId, refId)));
  return { ok: true };
}
