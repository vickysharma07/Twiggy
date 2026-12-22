import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { previewOrder } from "@/domain/service";
export const POST = handle(async (req) => previewOrder(await userFromRequest(req)));
