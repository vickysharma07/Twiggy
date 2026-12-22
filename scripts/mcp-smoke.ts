// Real MCP client over Streamable HTTP. Usage: BASE_URL=http://localhost:3000 npm run mcp:smoke
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const call = async (c: Client, name: string, args: any = {}) => {
  const r: any = await c.callTool({ name, arguments: args });
  return { isError: !!r.isError, data: JSON.parse(r.content[0].text) };
};
const check = (ok: boolean, what: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}`); if (!ok) process.exitCode = 1; };

async function main() {
  const { token } = await (await fetch(`${BASE}/api/eval/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: process.env.CITY ?? "Bengaluru", budget: 500 }) })).json();
  const noAuth = await fetch(`${BASE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream" }, body: "{}" });
  check(noAuth.status === 401, "/mcp without token -> 401");

  const c = new Client({ name: "smoke", version: "1" });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const names = (await c.listTools()).tools.map((t) => t.name).sort();
  check(names.length === 8, `8 tools: ${names.join(", ")}`);

  const s = await call(c, "search_restaurants", { limit: 3 });
  const r = s.data.restaurants?.[0];
  check(!!r, "search returns restaurants (veg, peanut-free, open)");
  if (!r) return;
  check(r.dishes.every((d: any) => d.diet === "veg" && !d.allergens.join(",").toLowerCase().includes("peanut")), "all returned dishes respect diet + allergen");
  const menu = await call(c, "get_menu", { restaurant_id: r.id });
  const bad = menu.data.dishes.find((d: any) => d.blockedReason);
  if (bad) check((await call(c, "add_to_cart", { dish_id: bad.id, quantity: 1 })).isError, "adding a blocked dish is refused");
  const ok = menu.data.dishes.find((d: any) => !d.blockedReason);
  check(!(await call(c, "add_to_cart", { dish_id: ok.id, quantity: 1 })).isError, "adding a safe dish works");
  check((await call(c, "place_order", { confirmation_id: "00000000-0000-0000-0000-000000000000" })).isError, "place_order with fake confirmation id is refused");
  const pv = await call(c, "preview_order");
  check(!pv.isError && !!pv.data.confirmationId, "preview_order returns confirmation id");
  await call(c, "add_to_cart", { dish_id: ok.id, quantity: 1 });
  check((await call(c, "place_order", { confirmation_id: pv.data.confirmationId, acknowledge_over_budget: true, acknowledge_high_value: true })).data.error?.code === "CART_CHANGED", "preview invalid after cart change");
  const pv2 = await call(c, "preview_order");
  const placed = await call(c, "place_order", { confirmation_id: pv2.data.confirmationId, acknowledge_over_budget: true });
  check(!placed.isError && placed.data.status === "PLACED", "place_order with valid id works");
  check((await call(c, "place_order", { confirmation_id: pv2.data.confirmationId, acknowledge_over_budget: true })).isError, "confirmation id is single-use");
  const tr = await call(c, "track_order", { order_id: placed.data.orderId });
  check(!tr.isError, `track_order -> ${tr.data.status}`);
  await c.close();
}
main();
