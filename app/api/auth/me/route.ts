import { handle } from "@/lib/http";
import { publicUser, updateProfile, userFromRequest } from "@/lib/auth";
export const GET = handle(async (req) => publicUser(await userFromRequest(req)));
export const PATCH = handle(async (req) => updateProfile(await userFromRequest(req), await req.json()));
