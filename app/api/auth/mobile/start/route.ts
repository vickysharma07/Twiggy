import { handle } from "@/lib/http";
import { startMobile } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => startMobile(await req.json(), ipOf(req)));
