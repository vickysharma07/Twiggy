import { handle, num } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { searchRestaurants } from "@/domain/service";
export const GET = handle(async (req) => {
  const user = await userFromRequest(req);
  const sp = new URL(req.url).searchParams;
  return {
    restaurants: await searchRestaurants(user, {
      query: sp.get("q") ?? undefined, cuisine: sp.get("cuisine") ?? undefined, city: sp.get("city") ?? undefined,
      veg: sp.has("veg") ? sp.get("veg") === "true" : undefined,
      maxPrice: num(sp, "maxPrice"), minRating: num(sp, "minRating"), maxEtaMin: num(sp, "maxEta"),
      minSpice: num(sp, "minSpice"), maxSpice: num(sp, "maxSpice"), limit: num(sp, "limit"),
      includeClosed: sp.get("includeClosed") === "true",
    }),
  };
});
