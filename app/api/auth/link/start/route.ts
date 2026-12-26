import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { startLink } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => startLink(await userFromRequest(req), await req.json(), ipOf(req)));
