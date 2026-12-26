import { handle } from "@/lib/http";
import { resendChallenge } from "@/domain/otp-service";
import { ipOf } from "@/lib/ratelimit";
export const POST = handle(async (req) => resendChallenge(String((await req.json()).challengeId ?? ""), ipOf(req)));
