import { handle } from "@/lib/http";
import { login } from "@/lib/auth";
export const POST = handle(async (req) => login(await req.json()));
