import { handle } from "@/lib/http";
import { logout } from "@/lib/auth";
export const POST = handle(async (req) => logout(req));
