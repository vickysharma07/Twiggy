import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { homeFeed } from "@/domain/extras";
export const GET = handle(async (req) => homeFeed(await userFromRequest(req)));
