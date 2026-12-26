import { handle } from "@/lib/http";
import { userFromRequest } from "@/lib/auth";
import { listFavorites, setFavorite } from "@/domain/extras";
export const GET = handle(async (req) => listFavorites(await userFromRequest(req)));
export const POST = handle(async (req) => { const b = await req.json(); return setFavorite(await userFromRequest(req), b.kind, String(b.id), true); });
export const DELETE = handle(async (req) => { const sp = new URL(req.url).searchParams; return setFavorite(await userFromRequest(req), sp.get("kind") ?? "", sp.get("id") ?? "", false); });
