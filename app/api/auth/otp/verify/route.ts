import { handle } from "@/lib/http";
import { optionalUser } from "@/lib/auth";
import { completeChallenge } from "@/lib/authflows";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => completeChallenge(await req.json(), await optionalUser(req), ipOf(req)));
