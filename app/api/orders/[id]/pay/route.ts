import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { startPayment } from "@/domain/service";
export const POST = handle(async (req, ctx) => startPayment(await userFromRequest(req), (await ctx.params).id));
