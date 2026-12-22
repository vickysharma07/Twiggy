// Usage: `npm run seed` (reads data/restaurants.json + data/dishes.json; ids kept as-is: R001.., D0001..)
import { readFileSync } from "fs";
import { db } from "../db";
import { dishes, restaurants } from "../db/schema";
import { mapDish, mapRestaurant, type RawDish, type RawRestaurant } from "../db/mapping";

async function main() {
  const rraw: RawRestaurant[] = JSON.parse(readFileSync("data/restaurants.json", "utf8"));
  const draw: RawDish[] = JSON.parse(readFileSync("data/dishes.json", "utf8"));
  const cuisine = new Map(rraw.map((r) => [r.id, r.cuisine]));
  const rs = rraw.map(mapRestaurant);
  const ds = draw.map((d) => mapDish(d, cuisine.get(d.restaurant_id) ?? ""));
  await db.delete(dishes);
  await db.delete(restaurants);
  for (let i = 0; i < rs.length; i += 200) await db.insert(restaurants).values(rs.slice(i, i + 200));
  for (let i = 0; i < ds.length; i += 500) await db.insert(dishes).values(ds.slice(i, i + 500));
  console.log(`seeded ${rs.length} restaurants (${rs.filter((r) => !r.isOpen).length} closed), ${ds.length} dishes`);
  process.exit(0);
}
main();
