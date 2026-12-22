import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { listOrders, placeOrder } from "@/domain/service";
export const GET = handle(async (req) => ({ orders: await listOrders(await userFromRequest(req)) }));
export const POST = handle(async (req) => {
  const u = await userFromRequest(req);
  const b = await req.json();
  return placeOrder(u, b.confirmationId, !!b.acknowledgeHighValue, !!b.acknowledgeOverBudget);
});
