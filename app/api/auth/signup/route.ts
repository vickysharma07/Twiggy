import { handle } from "@/lib/http";
import { startSignup } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => startSignup(await req.json(), ipOf(req)));
