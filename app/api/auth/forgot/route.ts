import { handle } from "@/lib/http";
import { startForgot } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => startForgot(await req.json(), ipOf(req)));
