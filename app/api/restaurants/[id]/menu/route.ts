import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { getMenu } from "@/domain/service";
export const GET = handle(async (req, ctx) => getMenu(await userFromRequest(req), (await ctx.params).id));
