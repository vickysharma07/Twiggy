import { handle } from "@/lib/http";
import { signup } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => signup(await req.json(), ipOf(req)));
