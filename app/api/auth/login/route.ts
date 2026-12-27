import { handle } from "@/lib/http";
import { login } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => login(await req.json(), ipOf(req)));
