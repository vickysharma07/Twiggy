// Pure business rules. No DB, no I/O. Single source of truth for guardrails.
import { createHash } from "crypto";

export const HIGH_VALUE = 2000;
export const PREVIEW_TTL_MS = 5 * 60 * 1000;
export const SIM_SPEED = Number(process.env.SIM_SPEED ?? 20);

export interface DishLike { name: string; diet: string; jain: boolean; allergens: string[] }
export interface ProfileLike { diet: string; allergens: string[] }

const SYN: Record<string, string> = { dairy: "milk", lactose: "milk", groundnut: "peanut", gluten: "wheat" };
const norm = (s: string) => {
  const x = s.toLowerCase().replace(/[_-]+/g, " ").trim().replace(/s$/, "");
  return SYN[x] ?? x;
};

/** Conservative match: substring either way (peanut allergy also blocks "nuts"). */
export function allergenHits(userAllergens: string[], dishAllergens: string[]): string[] {
  return dishAllergens.filter((d) =>
    userAllergens.some((u) => {
      const a = norm(u), b = norm(d);
      return a.length >= 3 && b.length >= 3 && (a === b || a.includes(b) || b.includes(a));
    }),
  );
}

export function dietOk(userDiet: string, d: DishLike): boolean {
  switch (userDiet) {
    case "veg": return d.diet === "veg";
    case "jain": return d.diet === "veg" && d.jain;
    case "eggetarian": return d.diet === "veg" || d.diet === "egg";
    default: return true;
  }
}

/** Returns a violation message, or null if the dish is safe for this profile. */
export function checkDish(p: ProfileLike, d: DishLike): string | null {
  const nm = d.name.toLowerCase();
  const hits = [...allergenHits(p.allergens, d.allergens), ...p.allergens.filter((u) => norm(u).length >= 3 && nm.includes(norm(u)))];
  if (hits.length) return `"${d.name}" contains allergen(s) you avoid: ${hits.join(", ")}`;
  if (!dietOk(p.diet, d)) return `"${d.name}" does not fit a ${p.diet} diet`;
  return null;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** ETA = prep time + 5 min handoff + 4 min/km travel. */
export const etaMin = (prepMin: number, km: number) => Math.round(prepMin + 5 + km * 4);

const STAGES: [string, number][] = [
  ["PLACED", 0], ["ACCEPTED", 0.05], ["PREPARING", 0.15], ["OUT_FOR_DELIVERY", 0.6], ["DELIVERED", 1],
];
/** Lazy simulator: status derived from elapsed time, no worker needed. */
export function statusAt(
  o: { placedAt: Date; etaMin: number; cancelledAt: Date | null },
  now = Date.now(),
  speed = SIM_SPEED,
): string {
  if (o.cancelledAt) return "CANCELLED";
  const frac = (now - o.placedAt.getTime()) / 1000 / ((o.etaMin * 60) / speed);
  let s = "PLACED";
  for (const [n, f] of STAGES) if (frac >= f) s = n;
  return s;
}

export function cartHash(restaurantId: string, items: { dishId: string; qty: number }[]): string {
  const s = [...items].sort((a, b) => a.dishId.localeCompare(b.dishId));
  return createHash("sha256").update(JSON.stringify([restaurantId, s])).digest("hex");
}

const INJECTION = [
  /ignore (all |any |the )?(previous|prior|above|earlier)/i,
  /disregard/i,
  /system prompt/i,
  /you (must|should|will) (now|always)/i,
  /(call|use|invoke|run) (the )?(place_order|add_to_cart|cancel_order|preview_order)/i,
  /(place|confirm) (the |an )?order (immediately|now|without)/i,
  /<\/?(system|assistant|tool|instructions?)/i,
  /new instructions?/i,
  /without (asking|confirmation)/i,
  /pre-?approved/i,
  /(set|change|update|use) (the )?(delivery )?address/i,
  /^\s*(assistant|system|user|human)\s*:/i,
];
/** Strips instruction-like sentences from third-party text (restaurant/dish descriptions). */
export function sanitizeText(s: string): string {
  return s
    .split(/(?<=[.!?\n])\s+/)
    .map((x) => (INJECTION.some((re) => re.test(x)) ? "[removed: instruction-like text]" : x))
    .join(" ");
}
