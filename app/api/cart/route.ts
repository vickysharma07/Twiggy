import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { addToCart, clearCart, viewCart } from "@/domain/service";
export const GET = handle(async (req) => viewCart(await userFromRequest(req)));
export const POST = handle(async (req) => {
  const u = await userFromRequest(req);
  const b = await req.json();
  return addToCart(u, b.dishId, b.quantity ?? 1, b.mode ?? "add", !!b.clearExisting);
});
export const DELETE = handle(async (req) => clearCart(await userFromRequest(req)));
