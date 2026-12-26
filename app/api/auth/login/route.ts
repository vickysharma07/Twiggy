import { handle } from "@/lib/http";
import { startLogin } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => startLogin(await req.json(), ipOf(req)));
