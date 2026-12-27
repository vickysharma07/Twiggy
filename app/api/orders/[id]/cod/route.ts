import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { payOnDelivery } from "@/domain/service";
export const POST = handle(async (req, ctx) => payOnDelivery(await userFromRequest(req), (await ctx.params).id));
