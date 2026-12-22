import { handle } from "@/lib/http";
import { signup } from "@/lib/auth";
export const POST = handle(async (req) => signup(await req.json()));
