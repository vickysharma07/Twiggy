import { handle } from "@/lib/http";
import { createEvalUser } from "@/lib/auth";
export const POST = handle(async (req) => createEvalUser(await req.json().catch(() => ({}))));
