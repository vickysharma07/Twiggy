import { handle } from "@/lib/http";
import { resendChallenge } from "@/domain/otp-service";
import { ipOf } from "@/lib/ratelimit";
import { DomainError } from "@/domain/errors";
export const POST = handle(async (req) => {
  if (process.env.AUTH_OTP_ENABLED !== "true") throw new DomainError("COMING_SOON", "This feature is coming soon.");
  return resendChallenge(String((await req.json()).challengeId ?? ""), ipOf(req));
});
