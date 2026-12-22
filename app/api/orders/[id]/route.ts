import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { cancelOrder, trackOrder } from "@/domain/service";
export const GET = handle(async (req, ctx) => trackOrder(await userFromRequest(req), (await ctx.params).id));
export const DELETE = handle(async (req, ctx) => cancelOrder(await userFromRequest(req), (await ctx.params).id));
