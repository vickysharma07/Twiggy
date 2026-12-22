import { ZodError } from "zod";
import { DomainError } from "@/domain/errors";

const STATUS: Record<string, number> = { UNAUTHORIZED: 401, NOT_FOUND: 404, CONFLICT: 409 };

export function toErr(e: unknown): { status: number; body: { code: string; message: string } } {
  if (e instanceof DomainError) return { status: STATUS[e.code] ?? 400, body: { code: e.code, message: e.message } };
  if (e instanceof ZodError) return { status: 400, body: { code: "BAD_INPUT", message: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") } };
  if (e instanceof SyntaxError) return { status: 400, body: { code: "BAD_JSON", message: "Invalid JSON" } };
  console.error(e);
  return { status: 500, body: { code: "INTERNAL", message: "Internal error" } };
}

export const handle = (fn: (req: Request, ctx: any) => Promise<unknown>) => async (req: Request, ctx: any) => {
  try {
    return Response.json(await fn(req, ctx));
  } catch (e) {
    const { status, body } = toErr(e);
    return Response.json({ error: body }, { status });
  }
};

export const num = (sp: URLSearchParams, k: string) => (sp.has(k) && sp.get(k) !== "" ? Number(sp.get(k)) : undefined);
