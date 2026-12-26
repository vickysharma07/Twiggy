export type Call = (path: string, method?: string, body?: unknown) => Promise<any>;

export const makeCall = (token: string): Call => async (path, method = "GET", body) => {
  const r = await fetch(path, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message ?? "Request failed"), j.error ?? {});
  return j;
};

export async function readSSE(res: Response, cb: (e: any) => void) {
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

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
export const CUISINES = ["Biryani", "Chinese", "Desserts", "Healthy", "North Indian", "Seafood", "South Indian", "Street Food"];
export const ALLERGENS = ["peanut", "tree nut", "dairy", "egg", "gluten", "soy", "shellfish"];
const EMOJI: Record<string, string> = { Biryani: "🍛", Chinese: "🥡", Desserts: "🍰", Healthy: "🥗", "North Indian": "🍲", Seafood: "🦐", "South Indian": "🥞", "Street Food": "🌮" };
const BG: Record<string, string> = { Biryani: "#fff1dc", Chinese: "#ffe8e8", Desserts: "#fde8f3", Healthy: "#e6f6e8", "North Indian": "#fff0d6", Seafood: "#e3f2fd", "South Indian": "#f3ecd9", "Street Food": "#fff4cf" };
export const emojiFor = (c?: string) => EMOJI[c ?? ""] ?? "🍽️";
export const bgFor = (c?: string) => BG[c ?? ""] ?? "#f1f1f3";
export const rupee = (n: number) => `₹${n}`;
export const TERMINAL = ["DELIVERED", "CANCELLED"];
export const STAGES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
export const STAGE_LABEL: Record<string, string> = { PLACED: "Placed", ACCEPTED: "Accepted", PREPARING: "Preparing", OUT_FOR_DELIVERY: "On the way", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
export const cleanText = (s: string) => (s ?? "").replace(/\[removed[^\]]*\]/g, "").trim();

export const PHOTO: Record<string, string | null> = {
  Biryani: "/img/dish-biryani.jpg", Chinese: "/img/dish-chinese.jpg", Desserts: "/img/dish-desserts.jpg", Healthy: "/img/dish-healthy.jpg",
  "North Indian": "/img/dish-north-indian.jpg", "South Indian": "/img/dish-south-indian.jpg", "Street Food": "/img/dish-street-food.jpg", Seafood: null,
};
export const THUMB: Record<string, string> = {
  Biryani: "/img/cat-biryani.jpg", Chinese: "/img/cat-chinese.jpg", Desserts: "/img/cat-desserts.jpg", Healthy: "/img/cat-healthy.jpg", Seafood: "/img/cat-seafood.jpg",
  "South Indian": "/img/cat-south-indian.jpg", "Street Food": "/img/cat-street-food.jpg", "Pure Veg": "/img/cat-pure-veg.jpg", "North Indian": "/img/cat-biryani.jpg",
};
export const COUNTRY_CODES: [string, string][] = [["+91", "India"], ["+1", "US / Canada"], ["+44", "UK"], ["+971", "UAE"], ["+65", "Singapore"], ["+61", "Australia"]];
export const DIET_LABEL: Record<string, string> = { veg: "Vegetarian", nonveg: "Non-veg", jain: "Jain", eggetarian: "Eggetarian" };
